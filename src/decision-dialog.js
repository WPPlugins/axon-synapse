/**
 * What to do with a topic: when discarding it from the queue (`topic`) or after
 * moving its draft to the trash (`draft`). The same questions as the Synapse panel.
 */
import {
	Button,
	CheckboxControl,
	Modal,
	Notice,
	RadioControl,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';

import { discardTopic, getVetoSuggestion, messageOf } from './api';
import { inFuture } from './dates';

const LATER = {
	'2w': { days: 14 },
	'1m': { months: 1 },
	'3m': { months: 3 },
	'6m': { months: 6 },
};

export function DecisionDialog( { topic, mode = 'topic', onClose, onDone } ) {
	const isDraft = mode === 'draft';
	const [ decision, setDecision ] = useState( isDraft ? 'keep' : 'never' );
	const [ later, setLater ] = useState( '3m' );
	const [ otherDate, setOtherDate ] = useState( '' );
	const [ reason, setReason ] = useState( '' );
	const [ suggestion, setSuggestion ] = useState( null );
	const [ veto, setVeto ] = useState( false );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( '' );

	useEffect( () => {
		if ( isDraft ) {
			return;
		}
		let active = true;
		// Without a suggestion the checkbox is not shown: discarding still works.
		getVetoSuggestion( topic.id )
			.then( ( s ) => active && s.term && setSuggestion( s ) )
			.catch( () => {} );
		return () => {
			active = false;
		};
	}, [ isDraft, topic.id ] );

	let until = null;
	if ( decision === 'later' ) {
		until = later === 'other' ? otherDate : inFuture( LATER[ later ] );
	}
	const ready = decision !== 'later' || Boolean( until );

	const submit = async ( event ) => {
		event.preventDefault();
		if ( decision === 'keep' ) {
			onClose();
			return;
		}
		setBusy( true );
		setError( '' );
		const term =
			decision === 'never' && veto && suggestion ? suggestion.term : null;
		try {
			const done = await discardTopic( topic.id, {
				decision,
				reason: reason || null,
				until,
				veto_term: term,
			} );
			onDone( { ...done, term } );
		} catch ( e ) {
			setError( messageOf( e ) );
			setBusy( false );
		}
	};

	return (
		<Modal
			title={
				isDraft
					? sprintf(
							/* translators: %s: topic. */
							__( 'What do we do with “%s”?', 'axon-synapse' ),
							topic.label
					  )
					: sprintf(
							/* translators: %s: topic. */
							__( 'Discard “%s”?', 'axon-synapse' ),
							topic.label
					  )
			}
			onRequestClose={ onClose }
			className="axon-synapse-dialog"
		>
			<form onSubmit={ submit }>
				{ error && (
					<Notice status="error" isDismissible={ false }>
						{ error }
					</Notice>
				) }
				{ isDraft && (
					<p>
						{ __(
							'The draft is in the trash and its topic is back in your Synapse queue.',
							'axon-synapse'
						) }
					</p>
				) }
				<RadioControl
					label={ __( 'What about this topic?', 'axon-synapse' ) }
					selected={ decision }
					onChange={ setDecision }
					options={ [
						...( isDraft
							? [
									{
										value: 'keep',
										label: __(
											'Leave it in the queue',
											'axon-synapse'
										),
									},
							  ]
							: [] ),
						{
							value: 'never',
							label: __(
								'Never write about this',
								'axon-synapse'
							),
						},
						{
							value: 'later',
							label: __( 'Not now, later', 'axon-synapse' ),
						},
						...( isDraft
							? []
							: [
									{
										value: 'once',
										label: __(
											'Just this topic',
											'axon-synapse'
										),
									},
							  ] ),
					] }
				/>
				{ decision === 'later' && (
					<SelectControl
						label={ __( 'Back in the queue in', 'axon-synapse' ) }
						value={ later }
						onChange={ setLater }
						options={ [
							{
								value: '2w',
								label: __( '2 weeks', 'axon-synapse' ),
							},
							{
								value: '1m',
								label: __( '1 month', 'axon-synapse' ),
							},
							{
								value: '3m',
								label: __( '3 months', 'axon-synapse' ),
							},
							{
								value: '6m',
								label: __( '6 months', 'axon-synapse' ),
							},
							{
								value: 'other',
								label: __( 'Another date', 'axon-synapse' ),
							},
						] }
						__nextHasNoMarginBottom
					/>
				) }
				{ decision === 'later' && later === 'other' && (
					<TextControl
						type="date"
						label={ __( 'Back in the queue on', 'axon-synapse' ) }
						value={ otherDate }
						min={ inFuture( { days: 1 } ) }
						max={ inFuture( { years: 1 } ) }
						onChange={ setOtherDate }
						__nextHasNoMarginBottom
					/>
				) }
				{ decision !== 'keep' && (
					<SelectControl
						label={ __( 'Why? (optional)', 'axon-synapse' ) }
						value={ reason }
						onChange={ setReason }
						options={ [
							{
								value: '',
								label: __( 'Choose a reason', 'axon-synapse' ),
							},
							{
								value: 'not_business',
								label: __(
									'It does not fit my business',
									'axon-synapse'
								),
							},
							{
								value: 'not_audience',
								label: __(
									'My customers are not interested',
									'axon-synapse'
								),
							},
							{
								value: 'names',
								label: __(
									'It names clients, places or brands',
									'axon-synapse'
								),
							},
							{
								value: 'no_info',
								label: __(
									'I have no real information to tell it',
									'axon-synapse'
								),
							},
							{
								value: 'published',
								label: __(
									'I have already published it',
									'axon-synapse'
								),
							},
							{
								value: 'other',
								label: __( 'Another reason', 'axon-synapse' ),
							},
						] }
						__nextHasNoMarginBottom
					/>
				) }
				{ decision === 'never' && suggestion && (
					<CheckboxControl
						label={ sprintf(
							/* translators: %s: word or phrase. */
							__(
								'Also veto everything that contains “%s”',
								'axon-synapse'
							),
							suggestion.term
						) }
						help={ sprintf(
							/* translators: %d: number of topics. */
							_n(
								'%d more topic in your queue has it. You can remove the veto at any time.',
								'%d more topics in your queue have it. You can remove the veto at any time.',
								suggestion.count,
								'axon-synapse'
							),
							suggestion.count
						) }
						checked={ veto }
						onChange={ setVeto }
						__nextHasNoMarginBottom
					/>
				) }
				<div className="axon-synapse-dialog__actions">
					<Button variant="tertiary" onClick={ onClose }>
						{ isDraft
							? __( 'Close', 'axon-synapse' )
							: __( 'Cancel', 'axon-synapse' ) }
					</Button>
					<Button
						variant="primary"
						type="submit"
						isBusy={ busy }
						disabled={ ! ready || busy }
					>
						{ isDraft
							? __( 'Save', 'axon-synapse' )
							: __( 'Discard', 'axon-synapse' ) }
					</Button>
				</div>
			</form>
		</Modal>
	);
}
