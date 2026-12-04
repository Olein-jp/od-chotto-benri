<?php
/**
 * 段落と見出しの画面幅ごとの改行。
 *
 * @package OD_Chotto_Benri
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * 編集ツールバーと表示用スタイルを読み込む。
 */
final class OD_Chotto_Benri_Responsive_Break_Feature {

	/**
	 * 機能のキーを取得する。
	 *
	 * @return string
	 */
	public function get_key() {
		return 'responsive_break';
	}

	/**
	 * 機能名を取得する。
	 *
	 * @return string
	 */
	public function get_label() {
		return __( 'Responsive line breaks', 'od-chotto-benri' );
	}

	/**
	 * 機能の説明を取得する。
	 *
	 * @return string
	 */
	public function get_description() {
		return __( 'Insert line breaks in paragraphs and headings for selected screen widths.', 'od-chotto-benri' );
	}

	/**
	 * 編集画面と公開側のフックを登録する。
	 *
	 * @return void
	 */
	public function register_hooks() {
		add_action( 'enqueue_block_editor_assets', array( $this, 'enqueue_editor_script' ) );
		add_action( 'enqueue_block_assets', array( $this, 'enqueue_styles' ) );
	}

	/**
	 * RichText 書式登録用のスクリプトを読み込む。
	 *
	 * @return void
	 */
	public function enqueue_editor_script() {
		$asset_path  = OD_CHOTTO_BENRI_PATH . 'build/responsive-break.asset.php';
		$script_path = OD_CHOTTO_BENRI_PATH . 'build/responsive-break.js';
		if ( ! is_file( $asset_path ) || ! is_file( $script_path ) ) {
			return;
		}

		$asset  = require $asset_path;
		$handle = 'od-chotto-benri-responsive-break';
		wp_enqueue_script(
			$handle,
			OD_CHOTTO_BENRI_URL . 'build/responsive-break.js',
			$asset['dependencies'],
			$asset['version'],
			true
		);
		wp_set_script_translations( $handle, 'od-chotto-benri', OD_CHOTTO_BENRI_PATH . 'languages' );
	}

	/**
	 * 公開側と編集キャンバスに同じメディアクエリを適用する。
	 *
	 * @return void
	 */
	public function enqueue_styles() {
		$breakpoints = OD_Chotto_Benri_Settings::get_breakpoints();
		$mobile      = $breakpoints['mobile'];
		$tablet      = $breakpoints['tablet'];
		$conditions  = array(
			'mobile'  => sprintf( '(width <= %dpx)', $mobile ),
			'tablet'  => sprintf( '(%dpx < width <= %dpx)', $mobile, $tablet ),
			'desktop' => sprintf( '(width > %dpx)', $tablet ),
		);

		$handle = 'od-chotto-benri-responsive-break';
		wp_register_style( $handle, false, array(), OD_CHOTTO_BENRI_VERSION );
		wp_enqueue_style( $handle );
		foreach ( $conditions as $viewport => $query ) {
			wp_add_inline_style(
				$handle,
				sprintf(
					'@media %1$s { .od-responsive-break.od-responsive-break--%2$s::after { content: "\A"; white-space: pre; } }',
					$query,
					$viewport
				)
			);
		}

		if ( is_admin() ) {
			wp_add_inline_style(
				$handle,
				'.block-editor-rich-text__editable .od-responsive-break { position: relative; }
				.block-editor-rich-text__editable .od-responsive-break::before {
					content: "↵"; position: absolute; z-index: 1; inset-inline-start: 0; top: -.2em;
					padding: 0 .12em; font: 12px/1.3 sans-serif; color: #fff; background: #3858e9;
					border-radius: 2px; cursor: pointer; user-select: none;
				}'
			);
		}
	}
}
