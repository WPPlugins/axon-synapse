/**
 * "Help us improve": a message to the Synapse team.
 */
import { Button, SelectControl, TextareaControl } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import { sendFeedback } from './api';

const MAX_TEXT = 2000;

export function Suggestions( { notify, fail } ) {
	const [ text, setText ] = useState( '' );
	const [ kind, setKind ] = useState( 'suggestion' );
	const [ busy, setBusy ] = useState( false );

	const submit = async ( event ) => {
		event.preventDefault();
		setBusy( true );
		try {
			await sendFeedback( { text: text.trim(), kind } );
			setText( '' );
			notify(
				__( 'Thank you. We read every suggestion.', 'axon-synapse' )
			);
		} catch ( e ) {
			fail( e );
		}
		setBusy( false );
	};

	return (
		<form className="axon-synapse-form" onSubmit={ submit }>
			<SelectControl
				label={ __( 'What is it?', 'axon-synapse' ) }
				value={ kind }
				onChange={ setKind }
				options={ [
					{
						value: 'suggestion',
						label: __( 'A suggestion', 'axon-synapse' ),
					},
					{
						value: 'improvement',
						label: __( 'An improvement', 'axon-synapse' ),
					},
					{
						value: 'criticism',
						label: __( 'A criticism', 'axon-synapse' ),
					},
				] }
				__nextHasNoMarginBottom
			/>
			<TextareaControl
				label={ __( 'What would you improve?', 'axon-synapse' ) }
				help={ __(
					'It is sent to the Synapse team on behalf of whoever connected this site.',
					'axon-synapse'
				) }
				value={ text }
				maxLength={ MAX_TEXT }
				rows={ 6 }
				onChange={ setText }
				__nextHasNoMarginBottom
			/>
			<Button
				variant="primary"
				type="submit"
				isBusy={ busy }
				disabled={ busy || ! text.trim() }
			>
				{ __( 'Send suggestion', 'axon-synapse' ) }
			</Button>
		</form>
	);
}
