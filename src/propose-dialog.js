/**
 * "Propose topics": the customer's own ideas, with optional directions and when.
 */
import {
	Button,
	Modal,
	Notice,
	RadioControl,
	TextareaControl,
	TextControl,
} from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

import { addIdeas, messageOf } from './api';
import { inFuture } from './dates';

const MAX_IDEAS = 20;
const MAX_LABEL = 200;
const MAX_NOTES = 2000;

export function ProposeDialog( { onClose, onDone } ) {
	const [ ideas, setIdeas ] = useState( [] );
	const [ text, setText ] = useState( '' );
	const [ notes, setNotes ] = useState( '' );
	const [ when, setWhen ] = useState( 'auto' );
	const [ dates, setDates ] = useState( {} );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( '' );

	const written = text.trim();
	// What is still in the box counts too: nobody should lose it for not pressing Enter.
	const all =
		written && ! ideas.includes( written ) && ideas.length < MAX_IDEAS
			? [ ...ideas, written ]
			: ideas;
	const ready =
		all.length > 0 &&
		( when !== 'date' || all.every( ( idea ) => dates[ idea ] ) );

	const keep = () => {
		setIdeas( all );
		setText( '' );
	};

	const submit = async () => {
		setBusy( true );
		setError( '' );
		try {
			await addIdeas(
				all.map( ( label ) => ( {
					label,
					when,
					...( when === 'date' ? { date: dates[ label ] } : {} ),
					...( notes.trim() ? { notes: notes.trim() } : {} ),
				} ) )
			);
			onDone( all.length );
		} catch ( e ) {
			setError( messageOf( e ) );
			setBusy( false );
		}
	};

	return (
		<Modal
			title={ __( 'Propose topics', 'axon-synapse' ) }
			onRequestClose={ onClose }
			className="axon-synapse-dialog"
		>
			{ error && (
				<Notice status="error" isDismissible={ false }>
					{ error }
				</Notice>
			) }
			<form
				onSubmit={ ( event ) => {
					event.preventDefault();
					keep();
				} }
			>
				<TextControl
					label={ __( 'Ideas or topics', 'axon-synapse' ) }
					help={ __(
						'Press Enter to add another one.',
						'axon-synapse'
					) }
					value={ text }
					maxLength={ MAX_LABEL }
					disabled={ ideas.length >= MAX_IDEAS }
					onChange={ setText }
					__nextHasNoMarginBottom
				/>
			</form>
			{ ideas.length > 0 && (
				<ul className="axon-synapse-ideas">
					{ ideas.map( ( idea ) => (
						<li key={ idea }>
							<span>{ idea }</span>
							<Button
								variant="link"
								aria-label={ sprintf(
									/* translators: %s: topic. */
									__( 'Remove “%s”', 'axon-synapse' ),
									idea
								) }
								onClick={ () =>
									setIdeas(
										ideas.filter( ( i ) => i !== idea )
									)
								}
							>
								{ __( 'Remove', 'axon-synapse' ) }
							</Button>
						</li>
					) ) }
				</ul>
			) }
			<TextareaControl
				label={ __(
					'Directions for the article (optional)',
					'axon-synapse'
				) }
				value={ notes }
				maxLength={ MAX_NOTES }
				onChange={ setNotes }
				__nextHasNoMarginBottom
			/>
			<RadioControl
				label={ __( 'When?', 'axon-synapse' ) }
				selected={ when }
				onChange={ setWhen }
				options={ [
					{
						value: 'next',
						label: __( 'The next article', 'axon-synapse' ),
					},
					{
						value: 'date',
						label: __( 'On a date I choose', 'axon-synapse' ),
					},
					{
						value: 'auto',
						label: __( 'Let Synapse decide', 'axon-synapse' ),
					},
				] }
			/>
			{ when === 'date' &&
				all.map( ( idea ) => (
					<TextControl
						key={ idea }
						type="date"
						label={ sprintf(
							/* translators: %s: topic. */
							__( 'Day for “%s”', 'axon-synapse' ),
							idea
						) }
						value={ dates[ idea ] ?? '' }
						min={ inFuture( { days: 1 } ) }
						max={ inFuture( { years: 1 } ) }
						onChange={ ( day ) =>
							setDates( { ...dates, [ idea ]: day } )
						}
						__nextHasNoMarginBottom
					/>
				) ) }
			<div className="axon-synapse-dialog__actions">
				<Button variant="tertiary" onClick={ onClose }>
					{ __( 'Cancel', 'axon-synapse' ) }
				</Button>
				<Button
					variant="primary"
					isBusy={ busy }
					disabled={ ! ready || busy }
					onClick={ submit }
				>
					{ __( 'Add to the queue', 'axon-synapse' ) }
				</Button>
			</div>
		</Modal>
	);
}
