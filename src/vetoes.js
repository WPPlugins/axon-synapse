/**
 * Vetoed words and discarded topics.
 */
import { Button, Spinner, TextControl } from '@wordpress/components';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';

import { addVeto, getVetoes, removeVeto, restoreTopic } from './api';
import { longDay } from './dates';

const MAX_VETO = 80;

function vetoLine( { count } ) {
	return count > 0
		? sprintf(
				/* translators: %d: number of topics. */
				_n(
					'Keeps %d topic out of the queue',
					'Keeps %d topics out of the queue',
					count,
					'axon-synapse'
				),
				count
		  )
		: __( 'No topic has it right now', 'axon-synapse' );
}

function discardedLine( { decision, until } ) {
	if ( decision === 'later' && until ) {
		return sprintf(
			/* translators: %s: date. */
			__( 'Not now, back on %s', 'axon-synapse' ),
			longDay( until )
		);
	}
	return decision === 'never'
		? __( 'Never', 'axon-synapse' )
		: __( 'Just this topic', 'axon-synapse' );
}

export function Vetoes( { canDecide, notify, fail } ) {
	const [ data, setData ] = useState( null );
	const [ failed, setFailed ] = useState( false );
	const [ term, setTerm ] = useState( '' );
	const [ busy, setBusy ] = useState( false );
	const top = useRef();

	const load = useCallback(
		() =>
			getVetoes()
				.then( ( next ) => {
					setData( next );
					setFailed( false );
				} )
				.catch( ( e ) => {
					setFailed( true );
					fail( e );
				} ),
		[ fail ]
	);
	useEffect( () => {
		load();
	}, [ load ] );

	const run = async ( action, message ) => {
		setBusy( true );
		try {
			await action();
			notify( message );
			// The button that was pressed may be gone.
			top.current?.focus();
		} catch ( e ) {
			fail( e );
		}
		setBusy( false );
	};

	if ( ! data ) {
		return failed ? (
			<p>
				<Button variant="secondary" onClick={ load }>
					{ __( 'Try again', 'axon-synapse' ) }
				</Button>
			</p>
		) : (
			<Spinner />
		);
	}

	return (
		<>
			<h2 ref={ top } tabIndex={ -1 }>
				{ __( 'Vetoed words', 'axon-synapse' ) }
			</h2>
			<p>
				{ __(
					'Synapse does not propose any topic that contains them.',
					'axon-synapse'
				) }
			</p>
			{ canDecide && (
				<form
					className="axon-synapse-inline"
					onSubmit={ ( event ) => {
						event.preventDefault();
						run(
							async () => {
								setData( await addVeto( term.trim() ) );
								setTerm( '' );
							},
							__( 'Veto added.', 'axon-synapse' )
						);
					} }
				>
					<TextControl
						label={ __( 'Word or phrase', 'axon-synapse' ) }
						value={ term }
						maxLength={ MAX_VETO }
						onChange={ setTerm }
						__nextHasNoMarginBottom
					/>
					<Button
						variant="secondary"
						type="submit"
						disabled={ busy || ! term.trim() }
					>
						{ __( 'Veto', 'axon-synapse' ) }
					</Button>
				</form>
			) }
			{ data.vetoes.length === 0 ? (
				<p>{ __( 'No vetoes yet.', 'axon-synapse' ) }</p>
			) : (
				<ul
					className="axon-synapse-list"
					aria-label={ __( 'Vetoed words', 'axon-synapse' ) }
				>
					{ data.vetoes.map( ( veto ) => (
						<li key={ veto.id } className="axon-synapse-row">
							<span className="axon-synapse-row__text">
								<strong>{ `“${ veto.term }”` }</strong>
								<span>{ vetoLine( veto ) }</span>
							</span>
							{ canDecide && (
								<Button
									variant="tertiary"
									disabled={ busy }
									aria-label={ sprintf(
										/* translators: %s: word or phrase. */
										__(
											'Remove veto “%s”',
											'axon-synapse'
										),
										veto.term
									) }
									onClick={ () =>
										run(
											async () =>
												setData(
													await removeVeto( veto.id )
												),
											__(
												'Veto removed.',
												'axon-synapse'
											)
										)
									}
								>
									{ __( 'Remove veto', 'axon-synapse' ) }
								</Button>
							) }
						</li>
					) ) }
				</ul>
			) }

			<h2>{ __( 'Discarded topics', 'axon-synapse' ) }</h2>
			{ data.discarded.length === 0 ? (
				<p>{ __( 'No discarded topics.', 'axon-synapse' ) }</p>
			) : (
				<ul
					className="axon-synapse-list"
					aria-label={ __( 'Discarded topics', 'axon-synapse' ) }
				>
					{ data.discarded.map( ( topic ) => (
						<li key={ topic.id } className="axon-synapse-row">
							<span className="axon-synapse-row__text">
								<strong>{ topic.label }</strong>
								<span>{ discardedLine( topic ) }</span>
							</span>
							{ canDecide && (
								<Button
									variant="tertiary"
									disabled={ busy }
									aria-label={ sprintf(
										/* translators: %s: topic. */
										__(
											'Return to the queue: “%s”',
											'axon-synapse'
										),
										topic.label
									) }
									onClick={ () =>
										run(
											async () => {
												await restoreTopic( topic.id );
												await load();
											},
											__(
												'Topic back in the queue.',
												'axon-synapse'
											)
										)
									}
								>
									{ __(
										'Return to the queue',
										'axon-synapse'
									) }
								</Button>
							) }
						</li>
					) ) }
				</ul>
			) }
		</>
	);
}
