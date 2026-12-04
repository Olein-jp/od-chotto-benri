// WordPress 6.5 には react-jsx-runtime スクリプトがない。
/* @jsxRuntime classic */
/* @jsx createElement */
/* @jsxFrag Fragment */

import {
	RichTextToolbarButton,
	useBlockEditContext,
} from '@wordpress/block-editor';
import { Button, Popover, ToggleControl } from '@wordpress/components';
import { createElement, Fragment, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import {
	getActiveFormats,
	insertObject,
	isCollapsed,
	registerFormatType,
	remove,
	useAnchor,
} from '@wordpress/rich-text';

const FORMAT = 'olein/responsive-break';
const CLASS_NAME = 'od-responsive-break';
const TITLE = __( 'Responsive line break', 'od-chotto-benri' );
const VIEWPORTS = {
	mobile: __( 'Break on mobile', 'od-chotto-benri' ),
	tablet: __( 'Break on tablet', 'od-chotto-benri' ),
	desktop: __( 'Break on desktop', 'od-chotto-benri' ),
};
const ALL_VIEWPORTS = Object.keys( VIEWPORTS );
const SETTINGS = {
	title: TITLE,
	tagName: 'span',
	className: CLASS_NAME,
	attributes: { viewports: 'class' },
	contentEditable: false,
	interactive: true,
	edit: Edit,
};

function createBreak( viewports ) {
	return {
		type: FORMAT,
		attributes: {
			viewports: viewports
				.map( ( viewport ) => CLASS_NAME + '--' + viewport )
				.join( ' ' ),
		},
		// 空の要素は RichText が保存しないため、表示に影響しないコメントを保持する。
		innerHTML: '<!--od-responsive-break-->',
	};
}

function BreakPopover( { anchor, classes, onApply, onClose, onRemove } ) {
	const [ isOpen, setIsOpen ] = useState( true );
	const [ viewports, setViewports ] = useState( () => {
		if ( classes === undefined ) {
			return ALL_VIEWPORTS;
		}
		const tokens = classes.split( /\s+/ );
		return ALL_VIEWPORTS.filter( ( viewport ) =>
			tokens.includes( CLASS_NAME + '--' + viewport )
		);
	} );

	if ( ! isOpen ) {
		return null;
	}

	function close() {
		setIsOpen( false );
		onClose?.();
	}

	return (
		<Popover
			anchor={ anchor }
			placement="bottom"
			focusOnMount="firstElement"
			onClose={ close }
			aria-label={ TITLE }
		>
			<div style={ { minWidth: '240px', padding: '16px' } }>
				<div style={ { display: 'grid', gap: '12px' } }>
					{ ALL_VIEWPORTS.map( ( viewport ) => (
						<ToggleControl
							key={ viewport }
							__nextHasNoMarginBottom
							label={ VIEWPORTS[ viewport ] }
							checked={ viewports.includes( viewport ) }
							onChange={ ( checked ) =>
								setViewports(
									checked
										? [ ...viewports, viewport ]
										: viewports.filter(
												( item ) => item !== viewport
										  )
								)
							}
						/>
					) ) }
				</div>
				<div
					style={ {
						display: 'flex',
						justifyContent: 'flex-end',
						gap: '8px',
						marginTop: '16px',
						paddingTop: '12px',
						borderTop:
							'1px solid var(--wp-components-color-gray-200, #ddd)',
					} }
				>
					{ onRemove && (
						<Button
							variant="tertiary"
							isDestructive
							onClick={ () => {
								close();
								onRemove();
							} }
						>
							{ __( 'Remove line break', 'od-chotto-benri' ) }
						</Button>
					) }
					<Button
						variant="primary"
						disabled={ viewports.length === 0 }
						onClick={ () => {
							close();
							onApply( viewports );
						} }
					>
						{ __( 'Apply', 'od-chotto-benri' ) }
					</Button>
				</div>
			</div>
		</Popover>
	);
}

function BreakControls( {
	value,
	onChange,
	onFocus,
	contentRef,
	isObjectActive,
	activeObjectAttributes,
} ) {
	const [ insertion, setInsertion ] = useState( null );
	const [ editRequest, setEditRequest ] = useState( 0 );
	const anchor = useAnchor( {
		editableContentElement: contentRef.current,
		settings: { ...SETTINGS, isActive: isObjectActive },
	} );

	function insertBreak( viewports ) {
		const { start } = insertion;
		const next = insertObject( insertion, createBreak( viewports ) );
		// リンク等の途中ではマーカーの両側で共通する書式を維持する。
		if ( start > 0 && start < insertion.text.length ) {
			next.formats[ start ] = getActiveFormats( {
				...insertion,
				start: start - 1,
				end: start + 1,
			} );
		}
		onChange( next );
		onFocus();
	}

	function updateBreak( viewports ) {
		const replacements = value.replacements.slice();
		replacements[ value.start ] = createBreak( viewports );
		onChange( { ...value, replacements, start: value.end } );
		onFocus();
	}

	return (
		<>
			<RichTextToolbarButton
				icon="editor-break"
				title={ TITLE }
				isActive={ isObjectActive }
				disabled={ ! isCollapsed( value ) && ! isObjectActive }
				onClick={ () => {
					if ( isObjectActive ) {
						setEditRequest( ( count ) => count + 1 );
					} else {
						setInsertion( value );
					}
				} }
			/>
			{ insertion && (
				<BreakPopover
					anchor={ anchor ?? contentRef.current }
					onClose={ () => setInsertion( null ) }
					onApply={ insertBreak }
				/>
			) }
			{ isObjectActive && ! insertion && (
				<BreakPopover
					key={ `${ value.start }:${ editRequest }` }
					anchor={ anchor ?? contentRef.current }
					classes={ activeObjectAttributes.viewports ?? '' }
					onApply={ updateBreak }
					onRemove={ () => {
						onChange( remove( value ) );
						onFocus();
					} }
				/>
			) }
		</>
	);
}

function Edit( props ) {
	const { name } = useBlockEditContext();
	if ( name !== 'core/paragraph' && name !== 'core/heading' ) {
		return null;
	}

	return <BreakControls { ...props } />;
}

registerFormatType( FORMAT, SETTINGS );
