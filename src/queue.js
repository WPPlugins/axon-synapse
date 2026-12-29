/**
 * Topic queue: what Synapse will write next, in order, and why each topic is there.
 */
import { Button, Icon, Spinner, VisuallyHidden } from '@wordpress/components';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';

import { getQueue, promoteTopic } from './api';
import { longDay } from './dates';
import { DecisionDialog } from './decision-dialog';
import { ProposeDialog } from './propose-dialog';

const PREVIEW = 10;

/**
 * Why a topic is in its place, with what Synapse knows. Neither estimated visits
 * nor a score: the order of the list is the priority.
 *
 * @param {Object} c Topic.
 */
function why( c ) {
	const number = ( n ) =>
		n.toLocaleString( document.documentElement.lang || undefined );
	const out = [];
	if ( c.user_idea ) {
		out.push( __( 'Your idea', 'axon-synapse' ) );
		if ( c.planned_for ) {
			out.push(
				sprintf(
					/* translators: %s: date. */
					__( 'set for %s', 'axon-synapse' ),
					longDay( c.planned_for )
				)
			);
		}
	} else if ( c.pinned ) {
		out.push( __( 'You put it first', 'axon-synapse' ) );
	}
	if ( c.gsc_best_position > 0 ) {
		out.push(
			sprintf(
				/* translators: %d: position in search results. */
				__( 'Position %d on Google', 'axon-synapse' ),
				Math.round( c.gsc_best_position )
			)
		);
	}
	if ( c.gsc_impressions > 0 ) {
		out.push(
			sprintf(
				/* translators: %s: number of impressions. */
				_n(
					'%s impression',
					'%s impressions',
					c.gsc_impressions,
					'axon-synapse'
				),
				number( c.gsc_impressions )
			)
		);
	}
	if ( c.search_volume ) {
		out.push(
			sprintf(
				/* translators: %s: number of searches. */
				_n(
					'%s search a month',
					'%s searches a month',
					c.search_volume,
					'axon-synapse'
				),
				number( c.search_volume )
			)
		);
	}
	if ( c.n_competitors > 0 ) {
		out.push(
			sprintf(
				/* translators: %d: number of competitors. */
				_n(
					'%d competitor covers it',
					'%d competitors cover it',
					c.n_competitors,
					'axon-synapse'
				),
				c.n_competitors
			)
		);
	}
	if ( c.from_topic && ! c.user_idea ) {
		out.push( __( 'One of your topics', 'axon-synapse' ) );
	}
	return out.join( ' · ' );
}

function Row( { topic, rank, busy, onPromote, onDiscard } ) {
	return (
		<li className="axon-synapse-row">
			<span className="axon-synapse-row__rank">
				{ topic.pinned || topic.status === 'planned' ? (
					<>
						<Icon icon="admin-post" size={ 18 } />
						<VisuallyHidden>
							{ __( 'Pinned', 'axon-synapse' ) }
						</VisuallyHidden>
					</>
				) : (
					rank
				) }
			</span>
			<span className="axon-synapse-row__text">
				<strong>{ topic.label }</strong>
				<span>{ why( topic ) }</span>
			</span>
			{ onPromote && (
				<Button
					variant="tertiary"
					disabled={ busy }
					onClick={ onPromote }
					aria-label={ sprintf(
						/* translators: %s: topic. */
						__( 'Write it next: “%s”', 'axon-synapse' ),
						topic.label
					) }
				>
					{ __( 'Write it next', 'axon-synapse' ) }
				</Button>
			) }
			{ onDiscard && (
				<Button
					variant="tertiary"
					isDestructive
					disabled={ busy }
					onClick={ onDiscard }
					aria-label={ sprintf(
						/* translators: %s: topic. */
						__( 'Discard “%s”', 'axon-synapse' ),
						topic.label
					) }
				>
					{ __( 'Discard', 'axon-synapse' ) }
				</Button>
			) }
		</li>
	);
}

export function Queue( { canDecide, draftsUrl, notify, fail } ) {
	const [ data, setData ] = useState( null );
	const [ failed, setFailed ] = useState( false );
	const [ showAll, setShowAll ] = useState( false );
	const [ busy, setBusy ] = useState( false );
	const [ discarding, setDiscarding ] = useState( null );
	const [ proposing, setProposing ] = useState( false );
	const list = useRef();

	const load = useCallback(
		() =>
			getQueue()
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

	const promote = async ( topic ) => {
		setBusy( true );
		try {
			await promoteTopic( topic.id );
			await load();
			notify(
				sprintf(
					/* translators: %s: topic. */
					__( '“%s” will be the next article.', 'axon-synapse' ),
					topic.label
				)
			);
			list.current?.focus();
		} catch ( e ) {
			fail( e );
		}
		setBusy( false );
	};

	const discarded = async ( { vetoed, term } ) => {
		setDiscarding( null );
		await load();
		notify(
			vetoed > 0
				? sprintf(
						/* translators: 1: number of topics, 2: word or phrase. */
						_n(
							'Topic discarded, and %1$d more with “%2$s”.',
							'Topic discarded, and %1$d more with “%2$s”.',
							vetoed,
							'axon-synapse'
						),
						vetoed,
						term
				  )
				: __( 'Topic discarded.', 'axon-synapse' )
		);
		// The button that opened the dialog is gone: keep the keyboard on the list.
		list.current?.focus();
	};

	const proposed = async ( count ) => {
		setProposing( false );
		await load();
		notify(
			sprintf(
				/* translators: %d: number of topics. */
				_n(
					'%d topic added to the queue.',
					'%d topics added to the queue.',
					count,
					'axon-synapse'
				),
				count
			)
		);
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

	const visible = showAll
		? data.candidates
		: data.candidates.slice( 0, PREVIEW );
	const empty = data.candidates.length + data.planned.length === 0;

	return (
		<>
			<div className="axon-synapse-bar">
				<p>
					{ __(
						'What Synapse will write next, in order. Each article arrives as a draft.',
						'axon-synapse'
					) }{ ' ' }
					<a href={ draftsUrl }>
						{ __( 'See the drafts', 'axon-synapse' ) }
					</a>
				</p>
				<div className="axon-synapse-bar__actions">
					<Button
						variant="tertiary"
						href={ data.links.planner }
						target="_blank"
						rel="noopener noreferrer"
					>
						{ __( 'Open in Synapse', 'axon-synapse' ) }
					</Button>
					{ canDecide && (
						<Button
							variant="primary"
							onClick={ () => setProposing( true ) }
						>
							{ __( 'Propose topics', 'axon-synapse' ) }
						</Button>
					) }
				</div>
			</div>

			{ empty ? (
				<p>{ __( 'The queue is empty.', 'axon-synapse' ) }</p>
			) : (
				<ol
					className="axon-synapse-list"
					aria-label={ __( 'Topic queue', 'axon-synapse' ) }
					ref={ list }
					tabIndex={ -1 }
				>
					{ data.planned.map( ( topic ) => (
						<Row
							key={ topic.id }
							topic={ topic }
							busy={ busy }
							onDiscard={
								canDecide
									? () => setDiscarding( topic )
									: undefined
							}
						/>
					) ) }
					{ visible.map( ( topic, index ) => (
						<Row
							key={ topic.id }
							topic={ topic }
							rank={ index + 1 }
							busy={ busy }
							onPromote={
								canDecide && index > 0
									? () => promote( topic )
									: undefined
							}
							onDiscard={
								canDecide
									? () => setDiscarding( topic )
									: undefined
							}
						/>
					) ) }
				</ol>
			) }
			{ data.candidates.length > PREVIEW && (
				<Button
					variant="link"
					onClick={ () => setShowAll( ! showAll ) }
				>
					{ showAll
						? __( 'Show fewer', 'axon-synapse' )
						: sprintf(
								/* translators: %d: number of topics. */
								__( 'Show all %d topics', 'axon-synapse' ),
								data.candidates.length
						  ) }
				</Button>
			) }

			{ discarding && (
				<DecisionDialog
					topic={ discarding }
					onClose={ () => setDiscarding( null ) }
					onDone={ discarded }
				/>
			) }
			{ proposing && (
				<ProposeDialog
					onClose={ () => setProposing( false ) }
					onDone={ proposed }
				/>
			) }
		</>
	);
}
