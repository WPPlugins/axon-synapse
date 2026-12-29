/**
 * Calls to this WordPress (`/wp-json/synapse/v1`), which forwards them to Synapse.
 */
import apiFetch from '@wordpress/api-fetch';
import { __ } from '@wordpress/i18n';

const call = ( path, method = 'GET', data ) =>
	apiFetch( { path: `/synapse/v1${ path }`, method, data } );

export const getQueue = () => call( '/queue' );
export const getVetoSuggestion = ( id ) =>
	call( `/topics/${ id }/veto-suggestion` );
export const discardTopic = ( id, data ) =>
	call( `/topics/${ id }/discard`, 'POST', data );
export const restoreTopic = ( id ) => call( `/topics/${ id }/restore`, 'POST' );
export const promoteTopic = ( id ) => call( `/topics/${ id }/promote`, 'POST' );
export const getVetoes = () => call( '/vetoes' );
export const addVeto = ( term ) => call( '/vetoes', 'POST', { term } );
export const removeVeto = ( id ) => call( `/vetoes/${ id }`, 'DELETE' );
export const addIdeas = ( ideas ) => call( '/ideas', 'POST', { ideas } );
export const sendFeedback = ( data ) => call( '/feedback', 'POST', data );
export const askAi = ( data ) => call( '/ai', 'POST', data );
export const getAi = ( taskId ) => call( `/ai/${ taskId }` );

export const needsConnection = ( error ) => error?.code === 'synapse_reconnect';

export const messageOf = ( error ) =>
	error?.message ||
	__( 'Something went wrong. Try again in a few minutes.', 'axon-synapse' );
