<?php
/**
 * Plugin settings.
 *
 * @package OD_Chotto_Benri
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Manages feature settings in wp-admin.
 */
final class OD_Chotto_Benri_Settings {

	/**
	 * Option name.
	 *
	 * @var string
	 */
	const OPTION_NAME = 'od_chotto_benri_settings';

	/**
	 * Settings page slug.
	 *
	 * @var string
	 */
	const PAGE_SLUG = 'od-chotto-benri';

	/**
	 * 画面幅ごとの改行設定のキー。
	 *
	 * @var string
	 */
	const BREAKPOINTS_KEY = 'responsive_break_widths';

	/**
	 * コアのレスポンシブブロックスタイルと同じ上限幅。
	 *
	 * @var array<string, int>
	 */
	const DEFAULT_BREAKPOINTS = array(
		'mobile' => 480,
		'tablet' => 782,
	);

	/**
	 * Feature registry.
	 *
	 * @var OD_Chotto_Benri_Feature_Registry
	 */
	private $registry;

	/**
	 * Constructor.
	 *
	 * @param OD_Chotto_Benri_Feature_Registry $registry Feature registry.
	 */
	public function __construct( OD_Chotto_Benri_Feature_Registry $registry ) {
		$this->registry = $registry;
	}

	/**
	 * Register WordPress hooks.
	 *
	 * @return void
	 */
	public function register_hooks() {
		add_action( 'admin_init', array( $this, 'register_settings' ) );
		add_action( 'admin_menu', array( $this, 'add_settings_page' ) );
	}

	/**
	 * Determine whether a feature is enabled.
	 *
	 * Missing options and newly registered features default to enabled.
	 *
	 * @param string $key Feature key.
	 * @return bool
	 */
	public function is_feature_enabled( $key ) {
		$settings = get_option( self::OPTION_NAME, array() );

		if ( ! is_array( $settings ) || ! array_key_exists( $key, $settings ) ) {
			return true;
		}

		return (bool) $settings[ $key ];
	}

	/**
	 * Register the option, section, and feature fields.
	 *
	 * @return void
	 */
	public function register_settings() {
		register_setting(
			self::PAGE_SLUG,
			self::OPTION_NAME,
			array(
				'type'              => 'array',
				'sanitize_callback' => array( $this, 'sanitize' ),
				'default'           => array(),
			)
		);

		add_settings_section(
			'od_chotto_benri_features',
			__( 'Features to use', 'od-chotto-benri' ),
			array( $this, 'render_section' ),
			self::PAGE_SLUG
		);

		foreach ( $this->registry->all() as $key => $feature ) {
			add_settings_field(
				'od_chotto_benri_' . $key,
				$feature['label'],
				array( $this, 'render_feature_field' ),
				self::PAGE_SLUG,
				'od_chotto_benri_features',
				array(
					'key'         => $key,
					'description' => $feature['description'],
				)
			);
		}

		add_settings_field(
			'od_chotto_benri_responsive_break_widths',
			__( 'Responsive line break widths', 'od-chotto-benri' ),
			array( $this, 'render_breakpoints_field' ),
			self::PAGE_SLUG,
			'od_chotto_benri_features'
		);
	}

	/**
	 * 保存された上限幅を取得する。
	 *
	 * @return array<string, int>
	 */
	public static function get_breakpoints() {
		$settings = get_option( self::OPTION_NAME, array() );
		return self::parse_breakpoints( $settings[ self::BREAKPOINTS_KEY ] ?? null ) ?? self::DEFAULT_BREAKPOINTS;
	}

	/**
	 * スマートフォンとタブレットの上限幅を検証する。
	 *
	 * @param mixed $widths 上限幅の設定値.
	 * @return array<string, int>|null
	 */
	private static function parse_breakpoints( $widths ) {
		if ( ! is_array( $widths ) ) {
			return null;
		}

		$limits = array( 'options' => array( 'min_range' => 1 ) );
		$mobile = filter_var( $widths['mobile'] ?? '', FILTER_VALIDATE_INT, $limits );
		$tablet = filter_var( $widths['tablet'] ?? '', FILTER_VALIDATE_INT, $limits );
		if ( false === $mobile || false === $tablet || $mobile >= $tablet ) {
			return null;
		}

		return array(
			'mobile' => $mobile,
			'tablet' => $tablet,
		);
	}

	/**
	 * Sanitize feature settings.
	 *
	 * @param mixed $input Submitted settings.
	 * @return array<string, bool|array<string, int>>
	 */
	public function sanitize( $input ) {
		$input  = is_array( $input ) ? $input : array();
		$output = array();

		foreach ( $this->registry->all() as $key => $feature ) {
			$output[ $key ] = isset( $input[ $key ] ) && '1' === (string) $input[ $key ];
		}

		$widths = $input[ self::BREAKPOINTS_KEY ] ?? null;
		if ( is_array( $widths ) && '1' === ( $widths['reset'] ?? '' ) ) {
			$output[ self::BREAKPOINTS_KEY ] = self::DEFAULT_BREAKPOINTS;
		} elseif ( array_key_exists( self::BREAKPOINTS_KEY, $input ) ) {
			$breakpoints = self::parse_breakpoints( $widths );
			if ( null === $breakpoints ) {
				add_settings_error(
					self::OPTION_NAME,
					'invalid_responsive_break_widths',
					__( 'Enter positive whole numbers for both widths, with the mobile width smaller than the tablet width.', 'od-chotto-benri' )
				);
			}
			$output[ self::BREAKPOINTS_KEY ] = $breakpoints ?? self::get_breakpoints();
		} else {
			$output[ self::BREAKPOINTS_KEY ] = self::get_breakpoints();
		}

		return $output;
	}

	/**
	 * Add the settings page.
	 *
	 * @return void
	 */
	public function add_settings_page() {
		add_options_page(
			__( 'OD Chotto Benri', 'od-chotto-benri' ),
			__( 'OD Chotto Benri', 'od-chotto-benri' ),
			'manage_options',
			self::PAGE_SLUG,
			array( $this, 'render_page' )
		);
	}

	/**
	 * Render settings section copy.
	 *
	 * @return void
	 */
	public function render_section() {
		echo '<p>' . esc_html__( 'Select the features you want to use. Newly added features are enabled by default.', 'od-chotto-benri' ) . '</p>';
	}

	/**
	 * Render a feature checkbox.
	 *
	 * @param array<string, string> $args Field arguments.
	 * @return void
	 */
	public function render_feature_field( $args ) {
		$key = $args['key'];
		?>
		<label>
			<input
				type="checkbox"
				name="<?php echo esc_attr( self::OPTION_NAME . '[' . $key . ']' ); ?>"
				value="1"
				<?php checked( $this->is_feature_enabled( $key ) ); ?>
			/>
			<?php echo esc_html( $args['description'] ); ?>
		</label>
		<?php
	}

	/**
	 * サイト全体の改行の上限幅を入力する欄を表示する。
	 *
	 * @return void
	 */
	public function render_breakpoints_field() {
		$breakpoints = self::get_breakpoints();
		$labels      = array(
			'mobile' => __( 'Maximum mobile width (px)', 'od-chotto-benri' ),
			'tablet' => __( 'Maximum tablet width (px)', 'od-chotto-benri' ),
		);
		$name        = self::OPTION_NAME . '[' . self::BREAKPOINTS_KEY . ']';
		?>
		<?php foreach ( $labels as $viewport => $label ) : ?>
			<p>
				<label>
					<?php echo esc_html( $label ); ?>
					<input type="text" inputmode="numeric" class="small-text"
						name="<?php echo esc_attr( $name . '[' . $viewport . ']' ); ?>"
						value="<?php echo esc_attr( $breakpoints[ $viewport ] ); ?>">
				</label>
			</p>
		<?php endforeach; ?>
		<p>
			<label>
				<input type="checkbox" name="<?php echo esc_attr( $name . '[reset]' ); ?>" value="1">
				<?php esc_html_e( 'Restore default widths (480 px and 782 px) on save', 'od-chotto-benri' ); ?>
			</label>
		</p>
		<?php
	}

	/**
	 * Render the settings page.
	 *
	 * @return void
	 */
	public function render_page() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		?>
		<div class="wrap">
			<h1><?php echo esc_html( get_admin_page_title() ); ?></h1>
			<form action="options.php" method="post">
				<?php
				settings_fields( self::PAGE_SLUG );
				do_settings_sections( self::PAGE_SLUG );
				submit_button();
				?>
			</form>
		</div>
		<?php
	}
}
