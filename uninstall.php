<?php
/**
 * Uninstall handler: revokes the connection in Synapse and deletes local options.
 *
 * @package AxonSynapse
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

if ( ! defined( 'AXON_SYNAPSE_VERSION' ) ) {
	define( 'AXON_SYNAPSE_VERSION', '0.1.0' );
}
require_once __DIR__ . '/includes/class-client.php';
require_once __DIR__ . '/includes/class-connection.php';

// Revokes the key in Synapse. If Synapse cannot be reached the plugin is gone and
// nothing can be shown afterwards: the warning lives in the Synapse panel instead
// (Settings → Connections still lists the connection until it is revoked there).
AxonSynapse\Connection::disconnect();
delete_option( 'axon_synapse_connection' );
delete_option( 'axon_synapse_revoked' );
delete_option( 'axon_synapse_revoke_failed' );
delete_option( 'axon_synapse_outbox' );
delete_transient( 'axon_synapse_summary' );
delete_transient( 'axon_synapse_update' );
wp_clear_scheduled_hook( 'axon_synapse_retry' );
