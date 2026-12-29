/**
 * Synapse inside WordPress: the "Synapse" screen, and the question about the topic
 * of a draft that has just been moved to the trash (Posts screen).
 */
import { Button, Notice, TabPanel } from '@wordpress/components';
import domReady from '@wordpress/dom-ready';
import { createRoot, useCallback, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import { messageOf, needsConnection } from './api';
import { DecisionDialog } from './decision-dialog';
import { Queue } from './queue';
import { Suggestions } from './suggestions';
import { Vetoes } from './vetoes';
import './copilot.css';

const settings = window.axonSynapse;

const TABS = { queue: Queue, vetoes: Vetoes, suggestions: Suggestions };

function App() {
	const [ connected, setConnected ] = useState( settings.connected );
	const [ notice, setNotice ] = useState( null );

	const notify = useCallback(
		( message ) => setNotice( { status: 'success', message } ),
		[]
	);
	const fail = useCallback( ( error ) => {
		if ( needsConnection( error ) ) {
			setConnected( false );
		} else {
			setNotice( { status: 'error', message: messageOf( error ) } );
		}
	}, [] );

	if ( ! connected ) {
		return (
			<>
				<p>
					{ __(
						'Connect this site to Synapse to see your topic queue here.',
						'axon-synapse'
					) }
				</p>
				<Button variant="primary" href={ settings.connectUrl }>
					{ __( 'Connect with Synapse', 'axon-synapse' ) }
				</Button>
			</>
		);
	}

	const tabs = [
		{ name: 'queue', title: __( 'Topic queue', 'axon-synapse' ) },
		{
			name: 'vetoes',
			title: __( 'Vetoed and discarded', 'axon-synapse' ),
		},
	];
	if ( settings.canDecide ) {
		tabs.push( {
			name: 'suggestions',
			title: __( 'Suggestions', 'axon-synapse' ),
		} );
	}

	return (
		<>
			{ notice && (
				<Notice
					status={ notice.status }
					onRemove={ () => setNotice( null ) }
				>
					{ notice.message }
				</Notice>
			) }
			<TabPanel tabs={ tabs } onSelect={ () => setNotice( null ) }>
				{ ( tab ) => {
					const Screen = TABS[ tab.name ];
					return (
						<Screen
							key={ tab.name }
							canDecide={ settings.canDecide }
							draftsUrl={ settings.draftsUrl }
							notify={ notify }
							fail={ fail }
						/>
					);
				} }
			</TabPanel>
		</>
	);
}

/** One question per trashed draft, one after another. */
function TrashedDrafts() {
	const [ topics, setTopics ] = useState( settings.trashed );
	const next = () => setTopics( ( all ) => all.slice( 1 ) );
	return topics.length > 0 ? (
		<DecisionDialog
			key={ topics[ 0 ].id }
			topic={ topics[ 0 ] }
			mode="draft"
			onClose={ next }
			onDone={ next }
		/>
	) : null;
}

domReady( () => {
	const screen = document.getElementById( 'axon-synapse-copilot' );
	if ( screen ) {
		createRoot( screen ).render( <App /> );
	} else if ( settings.trashed.length > 0 ) {
		const holder = document.body.appendChild(
			document.createElement( 'div' )
		);
		createRoot( holder ).render( <TrashedDrafts /> );
	}
} );
