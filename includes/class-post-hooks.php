<?php
/**
 * Synapse drafts in WordPress: post meta, publish/trash notices and the Posts column.
 *
 * With the plugin connected, Synapse sends each article as a draft with the
 * `_synapse_article` meta. When someone publishes it (or moves it to the trash)
 * the plugin tells Synapse. If Synapse cannot be reached the notice waits in a
 * small queue retried by WP Cron (20 notices at most, 3 attempts each).
 *
 * @package AxonSynapse
 */

namespace AxonSynapse;

use WP_Error;
use WP_Post;
use WP_Query;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Hooks on Synapse posts.
 */
class Post_Hooks {

	const META      = '_synapse_article';
	const QUEUE_OPT = 'axon_synapse_outbox';
	const CRON_HOOK = 'axon_synapse_retry';
	const QUEUE_MAX = 20;
	const ATTEMPTS  = 3;
	const RETRY_IN  = 5 * MINUTE_IN_SECONDS;

	const TRASHED_PREFIX = 'axon_synapse_trashed_';
	const TRASHED_TTL    = 10 * MINUTE_IN_SECONDS;

	/**
	 * Register every hook.
	 */
	public static function register(): void {
		add_action( 'init', array( __CLASS__, 'register_meta' ) );
		add_action( 'transition_post_status', array( __CLASS__, 'on_transition' ), 10, 3 );
		add_action( 'trashed_post', array( __CLASS__, 'on_trash' ) );
		add_action( self::CRON_HOOK, array( __CLASS__, 'retry' ) );
		add_filter( 'manage_posts_columns', array( __CLASS__, 'columns' ), 10, 2 );
		add_action( 'manage_posts_custom_column', array( __CLASS__, 'column' ), 10, 2 );
		add_action( 'restrict_manage_posts', array( __CLASS__, 'filter_control' ), 10, 1 );
		add_action( 'pre_get_posts', array( __CLASS__, 'filter_query' ) );
	}

	/**
	 * The meta Synapse writes through the REST API when it creates the draft.
	 */
	public static function register_meta(): void {
		register_post_meta(
			'post',
			self::META,
			array(
				'type'          => 'string',
				'single'        => true,
				'show_in_rest'  => true,
				'auth_callback' => static function () {
					return current_user_can( 'edit_posts' );
				},
			)
		);
	}

	/**
	 * Public code of the Synapse article behind a post, or '' for other posts.
	 *
	 * @param int $post_id Post ID.
	 */
	public static function code_of( int $post_id ): string {
		return (string) get_post_meta( $post_id, self::META, true );
	}

	/**
	 * A Synapse draft went live: tell Synapse its URL.
	 *
	 * @param string  $new_status New post status.
	 * @param string  $old_status Previous post status.
	 * @param WP_Post $post       The post.
	 */
	public static function on_transition( $new_status, $old_status, $post ): void {
		if ( 'publish' !== $new_status || 'publish' === $old_status || ! $post instanceof WP_Post ) {
			return;
		}
		$code = self::code_of( $post->ID );
		if ( '' === $code ) {
			return;
		}
		self::send(
			array(
				'event' => 'published',
				'code'  => $code,
				'body'  => array( 'url' => (string) get_permalink( $post ) ),
			)
		);
	}

	/**
	 * A Synapse draft went to the trash: its topic goes back to the queue in Synapse.
	 *
	 * @param int $post_id Post ID.
	 */
	public static function on_trash( $post_id ): void {
		$code = self::code_of( (int) $post_id );
		if ( '' === $code ) {
			return;
		}
		self::send(
			array(
				'event' => 'trashed',
				'code'  => $code,
				'body'  => null,
			)
		);
	}

	/**
	 * Send a notice; queue it if Synapse cannot be reached.
	 *
	 * @param array $item     Notice: event, code, body and attempts so far.
	 * @param bool  $is_retry Called from the retry (do not touch the cron here).
	 * @return bool Whether it is done (sent or dropped).
	 */
	private static function send( array $item, bool $is_retry = false ): bool {
		$token = Connection::token();
		if ( null === $token || ! Connection::is_connected() ) {
			return true;
		}
		$item['attempts'] = (int) ( $item['attempts'] ?? 0 ) + 1;

		$result = Client::article_event( $token, $item['code'], $item['event'], $item['body'] );
		if ( ! is_wp_error( $result ) ) {
			if ( 'trashed' === $item['event'] && ! $is_retry ) {
				self::remember_trashed( $result );
			}
			return true;
		}
		$status = Client::status_of( $result );
		if ( 401 === $status ) {
			Connection::mark_revoked( true );
			return true;
		}
		if ( $status >= 400 && $status < 500 ) {
			return true; // Synapse said no (unknown article, not a draft…): retrying will not help.
		}
		if ( $item['attempts'] >= self::ATTEMPTS ) {
			return true;
		}
		if ( ! $is_retry ) {
			self::enqueue( array( $item ) );
		}
		return false;
	}

	/**
	 * Keep the topic of the draft just trashed, to ask this user what to do with it
	 * on the Posts screen WordPress shows next (`Copilot::enqueue`).
	 *
	 * @param array $result Answer from Synapse: `topic` is null when there is nothing to ask.
	 */
	private static function remember_trashed( array $result ): void {
		$topic = $result['topic'] ?? null;
		if ( ! is_array( $topic ) || empty( $topic['id'] ) || ! current_user_can( 'publish_posts' ) ) {
			return;
		}
		$key      = self::TRASHED_PREFIX . get_current_user_id();
		$topics   = get_transient( $key );
		$topics   = is_array( $topics ) ? $topics : array();
		$topics[] = array(
			'id'    => (int) $topic['id'],
			'label' => sanitize_text_field( (string) ( $topic['label'] ?? '' ) ),
		);
		set_transient( $key, $topics, self::TRASHED_TTL );
	}

	/**
	 * Topics of the drafts this user has just trashed. Each one is asked about once.
	 *
	 * @return array<int,array{id:int,label:string}>
	 */
	public static function take_trashed(): array {
		$key    = self::TRASHED_PREFIX . get_current_user_id();
		$topics = get_transient( $key );
		if ( ! is_array( $topics ) || ! $topics ) {
			return array();
		}
		delete_transient( $key );
		return $topics;
	}

	/**
	 * Add notices to the queue (keeps the latest QUEUE_MAX) and schedule the retry.
	 *
	 * @param array $items Notices.
	 */
	private static function enqueue( array $items ): void {
		$queue = get_option( self::QUEUE_OPT, array() );
		$queue = array_slice( array_merge( is_array( $queue ) ? $queue : array(), $items ), -self::QUEUE_MAX );
		update_option( self::QUEUE_OPT, $queue, false );
		if ( ! wp_next_scheduled( self::CRON_HOOK ) ) {
			wp_schedule_single_event( time() + self::RETRY_IN, self::CRON_HOOK );
		}
	}

	/**
	 * WP Cron: send the queued notices again.
	 */
	public static function retry(): void {
		$queue = get_option( self::QUEUE_OPT, array() );
		update_option( self::QUEUE_OPT, array(), false );
		wp_clear_scheduled_hook( self::CRON_HOOK );

		$left = array();
		foreach ( is_array( $queue ) ? $queue : array() as $item ) {
			if ( ! is_array( $item ) || empty( $item['code'] ) || empty( $item['event'] ) ) {
				continue;
			}
			if ( ! self::send( $item, true ) ) {
				$item['attempts'] = (int) ( $item['attempts'] ?? 0 ) + 1;
				$left[]           = $item;
			}
		}
		if ( $left ) {
			self::enqueue( $left );
		}
	}

	/**
	 * Posts list: "Synapse" column.
	 *
	 * @param array  $columns   Columns.
	 * @param string $post_type Post type.
	 */
	public static function columns( $columns, $post_type = 'post' ): array {
		if ( 'post' !== $post_type ) {
			return (array) $columns;
		}
		$columns['synapse'] = __( 'Synapse', 'axon-synapse' );
		return $columns;
	}

	/**
	 * Posts list: the label on Synapse posts.
	 *
	 * @param string $column  Column name.
	 * @param int    $post_id Post ID.
	 */
	public static function column( $column, $post_id ): void {
		if ( 'synapse' !== $column || '' === self::code_of( (int) $post_id ) ) {
			return;
		}
		echo '<span class="axon-synapse-label" title="' . esc_attr__( 'Written by Synapse', 'axon-synapse' ) . '">' . esc_html__( 'Synapse', 'axon-synapse' ) . '</span>';
	}

	/**
	 * Posts list: "Only Synapse" filter.
	 *
	 * @param string $post_type Post type.
	 */
	public static function filter_control( $post_type ): void {
		if ( 'post' !== $post_type ) {
			return;
		}
		$current = self::requested_filter();
		?>
		<label class="screen-reader-text" for="axon-synapse-filter"><?php esc_html_e( 'Filter by author', 'axon-synapse' ); ?></label>
		<select name="synapse" id="axon-synapse-filter">
			<option value=""><?php esc_html_e( 'All posts', 'axon-synapse' ); ?></option>
			<option value="1" <?php selected( $current, '1' ); ?>><?php esc_html_e( 'Only Synapse', 'axon-synapse' ); ?></option>
		</select>
		<?php
	}

	/**
	 * Value of the filter in the admin Posts list.
	 */
	private static function requested_filter(): string {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only list filter.
		return isset( $_GET['synapse'] ) ? sanitize_key( wp_unslash( $_GET['synapse'] ) ) : '';
	}

	/**
	 * Only Synapse posts when the filter is on (query arg `synapse`, or the admin list).
	 *
	 * @param WP_Query $query Query.
	 */
	public static function filter_query( $query ): void {
		if ( ! $query instanceof WP_Query ) {
			return;
		}
		$flag = (string) $query->get( 'synapse' );
		if ( '' === $flag && is_admin() && $query->is_main_query() ) {
			$flag = self::requested_filter();
		}
		if ( '1' !== $flag ) {
			return;
		}
		$meta   = (array) $query->get( 'meta_query' );
		$meta[] = array(
			'key'     => self::META,
			'compare' => 'EXISTS',
		);
		$query->set( 'meta_query', $meta );
	}
}
