/* 検証専用サイトを対象に実行する。OD_BREAK_URL で接続先を指定できる。 */
const assert = require( 'node:assert/strict' );
const { chromium } = require( '@playwright/test' );

const base = process.env.OD_BREAK_URL || 'http://localhost:8888';
const className = '.od-responsive-break';
const paragraphText = 'お知らせの続きです。 Read more追記太字';
const expectedBreaks = [
	[ 480, [ false, true, false ] ],
	[ 481, [ false, false, true ] ],
	[ 782, [ false, false, true ] ],
	[ 783, [ true, false, false ] ],
];

async function placeCaret( block, selector, offset ) {
	await block.click();
	await block.evaluate(
		( editable, { target, index } ) => {
			const element = target
				? editable.querySelector( target )
				: editable;
			editable.focus();
			editable.ownerDocument
				.getSelection()
				.collapse( element.firstChild, index );
		},
		{ target: selector, index: offset }
	);
}

async function insertBreak( page, viewport ) {
	await page
		.getByRole( 'button', { name: 'More', exact: true } )
		.last()
		.click();
	await page.getByText( 'Responsive line break', { exact: true } ).click();
	for ( const device of [ 'mobile', 'tablet', 'desktop' ] ) {
		await page
			.getByLabel( 'Break on ' + device )
			.setChecked( device === viewport );
	}
	await page.getByRole( 'button', { name: 'Apply', exact: true } ).click();
}

async function clickMarker( page, frame, marker ) {
	await marker.waitFor( { state: 'attached' } );
	const point = await marker.evaluate( ( el ) => {
		const rect = el.getBoundingClientRect();
		return { x: rect.x + 5, y: rect.y + 5 };
	} );
	if ( frame !== page.mainFrame() ) {
		const iframe = await frame.frameElement();
		const bounds = await iframe.boundingBox();
		point.x += bounds.x;
		point.y += bounds.y;
	}
	await page.mouse.click( point.x, point.y );
}

async function getBreaks( root ) {
	return root
		.locator( className )
		.evaluateAll( ( markers ) =>
			markers.map(
				( marker ) =>
					marker.ownerDocument.defaultView.getComputedStyle(
						marker,
						'::after'
					).content !== 'none'
			)
		);
}

async function run() {
	const browser = await chromium.launch( {
		executablePath: process.env.OD_BREAK_CHROMIUM,
	} );
	try {
		const context = await browser.newContext( {
			viewport: { width: 1360, height: 900 },
		} );
		const page = await context.newPage();
		page.setDefaultTimeout( 10000 );
		const frontend = await context.newPage();
		await page.goto( base + '/wp-login.php' );
		await page.locator( '#user_login' ).fill( 'admin' );
		await page.locator( '#user_pass' ).fill( 'password' );
		await Promise.all( [
			page.waitForURL( ( url ) =>
				url.pathname.startsWith( '/wp-admin/' )
			),
			page.locator( '#wp-submit' ).click(),
		] );
		await page.goto( base + '/wp-admin/post-new.php' );
		await page.waitForFunction( () =>
			wp.data
				.select( 'core/rich-text' )
				?.getFormatType( 'olein/responsive-break' )
		);
		if ( process.env.OD_BREAK_UNITONE ) {
			assert.ok(
				await page.evaluate(
					() =>
						!! wp.data
							.select( 'core/rich-text' )
							.getFormatType( 'unitone/br' )
				)
			);
		}

		const [ paragraphId, headingId ] = await page.evaluate( ( unitone ) => {
			for ( const store of [ 'core/edit-post', 'core/editor' ] ) {
				if (
					wp.data.select( store )?.isFeatureActive?.( 'welcomeGuide' )
				) {
					wp.data.dispatch( store ).toggleFeature( 'welcomeGuide' );
				}
			}
			const blocks = [
				wp.blocks.createBlock( 'core/paragraph', {
					content:
						'お知らせの続きです。 <a href="/about">Read more</a><span class="od-inline-attributes extra">追記</span><br><strong>太字</strong>',
				} ),
				wp.blocks.createBlock( 'core/heading', {
					content:
						'見出しの続きです' +
						( unitone
							? '<span class="unitone-br unitone-br--disable:mobile"><br></span>'
							: '' ),
				} ),
			];
			wp.data.dispatch( 'core/block-editor' ).resetBlocks( blocks );
			wp.data
				.dispatch( 'core/editor' )
				.editPost( { title: 'レスポンシブ改行の検証' } );
			return blocks.map( ( block ) => block.clientId );
		}, Boolean( process.env.OD_BREAK_UNITONE ) );
		await page.waitForFunction( ( id ) => {
			const documents = [
				document,
				...Array.from(
					document.querySelectorAll( 'iframe' ),
					( frame ) => frame.contentDocument
				),
			];
			return documents.some( ( doc ) =>
				doc?.getElementById( 'block-' + id )
			);
		}, paragraphId );
		const frames = await Promise.all(
			page.frames().map( async ( frame ) => {
				return ( await frame
					.locator( '#block-' + paragraphId )
					.count() )
					? frame
					: null;
			} )
		);
		const frame = frames.find( Boolean );
		const paragraph = frame.locator( '#block-' + paragraphId );
		const heading = frame.locator( '#block-' + headingId );

		await placeCaret( paragraph, null, 5 );
		await insertBreak( page, 'desktop' );
		await placeCaret( paragraph, 'a', 4 );
		await insertBreak( page, 'mobile' );
		await placeCaret( heading, null, 3 );
		await insertBreak( page, 'desktop' );
		await clickMarker( page, frame, heading.locator( className ) );
		await page.getByLabel( 'Break on tablet' ).check();
		await page.getByLabel( 'Break on desktop' ).uncheck();
		await page
			.getByRole( 'button', { name: 'Apply', exact: true } )
			.click();
		await placeCaret( heading, null, 1 );
		await insertBreak( page, 'mobile' );
		await clickMarker( page, frame, heading.locator( className ).first() );
		await page.getByRole( 'button', { name: 'Remove line break' } ).click();
		assert.equal( await heading.locator( className ).count(), 1 );
		assert.equal( await paragraph.locator( 'a' ).count(), 1 );
		assert.equal( await paragraph.textContent(), paragraphText );
		assert.equal( await paragraph.locator( 'br' ).count(), 1 );

		if ( frame !== page.mainFrame() ) {
			const iframe = await frame.frameElement();
			const original = await iframe.getAttribute( 'style' );
			for ( const [ width, expected ] of expectedBreaks ) {
				await iframe.evaluate( ( element, pixels ) => {
					element.style.setProperty(
						'width',
						pixels + 'px',
						'important'
					);
					element.style.setProperty(
						'max-width',
						'none',
						'important'
					);
					element.style.setProperty( 'flex', 'none', 'important' );
				}, width );
				await frame.waitForFunction(
					( pixels ) => window.innerWidth === pixels,
					width
				);
				assert.deepEqual(
					await getBreaks( frame ),
					expected,
					'編集キャンバス ' + width
				);
			}
			await iframe.evaluate( ( element, style ) => {
				if ( style === null ) {
					element.removeAttribute( 'style' );
				} else {
					element.setAttribute( 'style', style );
				}
			}, original );
		}

		const id = await page.evaluate( async () => {
			const editor = wp.data.dispatch( 'core/editor' );
			editor.editPost( { status: 'publish' } );
			await editor.savePost();
			return wp.data.select( 'core/editor' ).getCurrentPostId();
		} );
		await page.goto(
			`${ base }/wp-admin/post.php?post=${ id }&action=edit`
		);
		await page.waitForFunction( () => {
			const blocks = wp.data.select( 'core/block-editor' )?.getBlocks();
			return (
				blocks?.length === 2 &&
				blocks.every( ( block ) => block.isValid )
			);
		} );

		const publicUrl = base + '/?p=' + id;
		await frontend.goto( publicUrl );
		assert.deepEqual( await frontend.locator( className ).count(), 3 );
		for ( const [ width, expected ] of expectedBreaks ) {
			await frontend.setViewportSize( { width, height: 800 } );
			assert.deepEqual(
				await getBreaks( frontend ),
				expected,
				String( width )
			);
			if ( process.env.OD_BREAK_UNITONE ) {
				const unitoneBreak = frontend.locator( '.unitone-br br' );
				assert.equal(
					await unitoneBreak.evaluate(
						( element ) =>
							element.ownerDocument.defaultView.getComputedStyle(
								element
							).display === 'none'
					),
					width < 600
				);
			}
		}
		const publicParagraph = frontend
			.locator( 'p' )
			.filter( { has: frontend.locator( className ) } );
		assert.equal( await publicParagraph.textContent(), paragraphText );
		assert.equal( await publicParagraph.locator( 'a' ).count(), 1 );
		assert.equal(
			await publicParagraph.locator( 'strong' ).textContent(),
			'太字'
		);
		assert.equal(
			await publicParagraph
				.locator( '.od-inline-attributes' )
				.textContent(),
			'追記'
		);
		assert.equal( await publicParagraph.locator( 'br' ).count(), 1 );

		const settingsUrl =
			base + '/wp-admin/options-general.php?page=od-chotto-benri';
		await page.goto( settingsUrl );
		await page.getByLabel( 'Maximum mobile width (px)' ).fill( '500' );
		await page.getByLabel( 'Maximum tablet width (px)' ).fill( '800' );
		await page.getByRole( 'button', { name: 'Save Changes' } ).click();
		await frontend.reload();
		assert.deepEqual( await getBreaks( frontend ), [ false, false, true ] );
		await page.getByLabel( 'Maximum mobile width (px)' ).fill( '900' );
		await page.getByRole( 'button', { name: 'Save Changes' } ).click();
		await page
			.getByText( /Enter positive whole numbers for both widths/ )
			.waitFor();
		assert.equal(
			await page.getByLabel( 'Maximum mobile width (px)' ).inputValue(),
			'500'
		);
		assert.equal(
			await page.getByLabel( 'Maximum tablet width (px)' ).inputValue(),
			'800'
		);
		await page.getByLabel( /Restore default widths/ ).check();
		await page.getByRole( 'button', { name: 'Save Changes' } ).click();
		await frontend.reload();
		assert.deepEqual( await getBreaks( frontend ), [ true, false, false ] );

		const feature = page.getByLabel(
			/Insert line breaks in paragraphs and headings/
		);
		await feature.uncheck();
		await page.getByRole( 'button', { name: 'Save Changes' } ).click();
		await frontend.reload();
		assert.deepEqual( await getBreaks( frontend ), [
			false,
			false,
			false,
		] );
		assert.equal( await publicParagraph.textContent(), paragraphText );
		await feature.check();
		await page.getByRole( 'button', { name: 'Save Changes' } ).click();
		await page.goto( base + '/wp-admin/plugins.php' );
		const plugin = page.locator( 'tr[data-slug="od-chotto-benri"]' );
		await plugin.getByRole( 'link', { name: 'Deactivate' } ).click();
		await frontend.reload();
		assert.deepEqual( await getBreaks( frontend ), [
			false,
			false,
			false,
		] );
		assert.equal( await publicParagraph.textContent(), paragraphText );
		await plugin.getByRole( 'link', { name: /^Activate/ } ).click();
		await frontend.reload();
		assert.deepEqual( await getBreaks( frontend ), [ true, false, false ] );
		process.stdout.write( '画面幅ごとの改行を検証しました。\n' );
	} finally {
		await browser.close();
	}
}

run().catch( ( error ) => {
	process.stderr.write( String( error.stack ?? error ) + '\n' );
	process.exitCode = 1;
} );
