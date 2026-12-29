<?php
/**
 * WordPress REST proxy routes under `/wp-json/synapse/v1`.
 * The Synapse key never leaves PHP.
 *
 * @package AxonSynapse
 */

namespace AxonSynapse;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * REST routes of the plugin.
 */
class Rest {

	const NAMESPACE_V1 = 'synapse/v1';

	/**
	 * Register REST routes for the plugin.
	 */
	public static function register_routes(): void {
		register_rest_route(
			self::NAMESPACE_V1,
			'/status',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'get_status' ),
				'permission_callback' => array( __CLASS__, 'can_edit' ),
			)
		);

		register_rest_route(
			self::NAMESPACE_V1,
			'/connection/start',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'start_connection' ),
				'permission_callback' => array( __CLASS__, 'can_manage' ),
			)
		);

		register_rest_route(
			self::NAMESPACE_V1,
			'/connection',
			array(
				'methods'             => 'DELETE',
				'callback'            => array( __CLASS__, 'delete_connection' ),
				'permission_callback' => array( __CLASS__, 'can_manage' ),
			)
		);

		self::register_copilot_routes();
		self::register_ai_routes();
	}

	/**
	 * AI in the post editor: the text goes to Synapse and nothing is saved here.
	 */
	private static function register_ai_routes(): void {
		$option = array( 'type' => 'string' );
		self::proxy(
			'POST',
			'/ai',
			'can_edit',
			array(
				'action' => array(
					'type'     => 'string',
					'required' => true,
					'enum'     => array( 'improve', 'shorten', 'expand', 'simplify', 'fix' ),
				),
				'target' => array(
					'type'     => 'string',
					'required' => true,
					'enum'     => array( 'title', 'meta', 'fragment' ),
				),
				'text'   => array(
					'type'      => 'string',
					'required'  => true,
					'minLength' => 1,
					'maxLength' => 60000, // AI_FRAGMENT_MAX in Synapse.
				),
				'title'  => $option,
				'code'   => $option,
			)
		);
		self::proxy( 'GET', '/ai/(?P<task_id>[0-9a-f-]{36})', 'can_edit' );
	}

	/**
	 * Topic queue (copilot): each route forwards to the same path in Synapse.
	 *
	 * Reading needs `edit_posts`; deciding needs `publish_posts`. Only the fields
	 * declared here are forwarded, and Synapse validates them again.
	 */
	private static function register_copilot_routes(): void {
		$topic  = '/topics/(?P<id>\\d+)';
		$text   = array(
			'type'      => 'string',
			'required'  => true,
			'minLength' => 1,
		);
		$option = array( 'type' => array( 'string', 'null' ) );

		self::proxy( 'GET', '/queue', 'can_edit' );
		self::proxy( 'GET', $topic . '/veto-suggestion', 'can_edit' );
		self::proxy(
			'POST',
			$topic . '/discard',
			'can_decide',
			array(
				'decision'  => array(
					'type'     => 'string',
					'required' => true,
					'enum'     => array( 'never', 'later', 'once' ),
				),
				'reason'    => $option,
				'until'     => $option,
				'veto_term' => $option,
			)
		);
		self::proxy( 'POST', $topic . '/restore', 'can_decide' );
		self::proxy( 'POST', $topic . '/promote', 'can_decide' );
		self::proxy( 'GET', '/vetoes', 'can_edit' );
		self::proxy( 'POST', '/vetoes', 'can_decide', array( 'term' => $text ) );
		self::proxy( 'DELETE', '/vetoes/(?P<id>\\d+)', 'can_decide' );
		self::proxy(
			'POST',
			'/ideas',
			'can_decide',
			array(
				'ideas' => array(
					'type'     => 'array',
					'required' => true,
					'minItems' => 1,
					'maxItems' => 20,
					'items'    => array(
						'type'                 => 'object',
						'additionalProperties' => false,
						'properties'           => array(
							'label' => $text,
							'when'  => array(
								'type' => 'string',
								'enum' => array( 'next', 'date', 'auto' ),
							),
							'date'  => $option,
							'notes' => $option,
						),
					),
				),
			)
		);
		self::proxy(
			'POST',
			'/feedback',
			'can_decide',
			array(
				'text' => $text,
				'kind' => $option,
			)
		);
	}

	/**
	 * Register one route that forwards to the same path in Synapse.
	 *
	 * @param string $method     HTTP method.
	 * @param string $route      Route pattern, the same in both sides.
	 * @param string $permission Method of this class that checks the capability.
	 * @param array  $fields     Body fields that are validated and forwarded.
	 */
	private static function proxy( string $method, string $route, string $permission, array $fields = array() ): void {
		register_rest_route(
			self::NAMESPACE_V1,
			$route,
			array(
				'methods'             => $method,
				'callback'            => static function ( WP_REST_Request $request ) use ( $method, $fields ) {
					return self::forward( $method, $request, array_keys( $fields ) );
				},
				'permission_callback' => array( __CLASS__, $permission ),
				'args'                => $fields,
			)
		);
	}

	/**
	 * Send the request to Synapse with the site key and translate the answer.
	 *
	 * @param string          $method  HTTP method.
	 * @param WP_REST_Request $request Request from the browser, already validated.
	 * @param string[]        $fields  Body fields to forward.
	 * @return WP_REST_Response|WP_Error
	 */
	private static function forward( string $method, WP_REST_Request $request, array $fields ) {
		$token = Connection::token();
		if ( null === $token || ! Connection::is_connected() || Connection::is_revoked() ) {
			return self::reconnect_error();
		}

		$body = null;
		foreach ( $fields as $field ) {
			if ( null !== $request->get_param( $field ) ) {
				$body[ $field ] = $request->get_param( $field );
			}
		}

		// The route is `/synapse/v1/...`, matched against the patterns above.
		$path   = substr( $request->get_route(), strlen( '/' . self::NAMESPACE_V1 ) );
		$result = Client::request( $method, '/api/plugin/v1' . $path, $body, $token );
		if ( is_wp_error( $result ) ) {
			return self::public_error( $result );
		}
		return new WP_REST_Response( $result ? $result : array( 'ok' => true ), 200 );
	}

	/**
	 * Error shown on screen: Synapse's own reason, or a plain one for connection problems.
	 *
	 * @param WP_Error $error Error returned by the client.
	 */
	private static function public_error( WP_Error $error ): WP_Error {
		$status = Client::status_of( $error );
		if ( 401 === $status ) {
			Connection::mark_revoked( true );
			return self::reconnect_error();
		}
		// Any other 402 is a limit of the free month, with its own explanation.
		if ( 402 === $status && 'plugin_plan' === $error->get_error_message() ) {
			return new WP_Error( 'synapse_plan', __( 'Your Synapse plan does not include the WordPress plugin. Choose a plan in Synapse to continue.', 'axon-synapse' ), array( 'status' => 402 ) );
		}
		if ( 403 === $status ) {
			return new WP_Error( 'synapse_role', __( 'The person who connected this site can no longer manage it in Synapse. Ask an administrator to connect it again.', 'axon-synapse' ), array( 'status' => 403 ) );
		}
		if ( 0 === $status || $status >= 500 ) {
			return new WP_Error( 'synapse_unreachable', __( 'Synapse could not be reached. Try again in a few minutes.', 'axon-synapse' ), array( 'status' => 502 ) );
		}
		if ( 'plugin_rate_limited' === $error->get_error_message() ) {
			return new WP_Error( 'synapse_busy', __( 'Too many requests. Wait a minute and try again.', 'axon-synapse' ), array( 'status' => 429 ) );
		}
		return new WP_Error( 'synapse_error', $error->get_error_message(), array( 'status' => $status ) );
	}

	/**
	 * This site is not connected (or Synapse revoked its key).
	 */
	private static function reconnect_error(): WP_Error {
		return new WP_Error( 'synapse_reconnect', __( 'This site is not connected to Synapse.', 'axon-synapse' ), array( 'status' => 409 ) );
	}

	/**
	 * Editors and above can view connection status.
	 */
	public static function can_edit(): bool {
		return current_user_can( 'edit_posts' );
	}

	/**
	 * Authors and above can change the topic queue.
	 */
	public static function can_decide(): bool {
		return current_user_can( 'publish_posts' );
	}

	/**
	 * Only administrators can connect or disconnect the plugin.
	 */
	public static function can_manage(): bool {
		return current_user_can( 'manage_options' );
	}

	/**
	 * GET /wp-json/synapse/v1/status
	 *
	 * @return WP_REST_Response
	 */
	public static function get_status() {
		return new WP_REST_Response( Connection::status(), 200 );
	}

	/**
	 * POST /wp-json/synapse/v1/connection/start
	 *
	 * @return WP_REST_Response|\WP_Error
	 */
	public static function start_connection() {
		$result = Connection::start();
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		return new WP_REST_Response( $result, 200 );
	}

	/**
	 * DELETE /wp-json/synapse/v1/connection
	 *
	 * @return WP_REST_Response
	 */
	public static function delete_connection() {
		Connection::disconnect();
		// `revoke_failed`: Synapse could not be told; the key may still work there.
		return new WP_REST_Response(
			array(
				'ok'            => true,
				'revoke_failed' => null !== Connection::revoke_failed(),
			),
			200
		);
	}
}
