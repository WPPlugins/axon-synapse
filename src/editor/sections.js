/**
 * What the AI offers on each text, the same in the block editor and in the classic one.
 */
import { Button, Notice, PanelBody, Spinner } from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import { plain } from './text';
import './editor.css';

export const TITLE_MAX = 300; // TITLE_MAX in Synapse.

const ACTIONS = [
	[ 'improve', __( 'Improve', 'axon-synapse' ) ],
	[ 'shorten', __( 'Shorten', 'axon-synapse' ) ],
	[ 'expand', __( 'Expand', 'axon-synapse' ) ],
	[ 'simplify', __( 'Simplify', 'axon-synapse' ) ],
	[ 'fix', __( 'Fix', 'axon-synapse' ) ],
];

function Suggestion( { job, onAccept, onDiscard } ) {
	const read = job.source.target === 'fragment' ? plain : ( text ) => text;
	return (
		<>
			<dl>
				<dt>{ __( 'Now', 'axon-synapse' ) }</dt>
				<dd>{ read( job.source.text ) }</dd>
				<dt>{ __( 'Suggestion', 'axon-synapse' ) }</dt>
				<dd className="is-new">{ read( job.text ) }</dd>
			</dl>
			<div className="axon-synapse-editor__buttons">
				<Button variant="primary" onClick={ onAccept }>
					{ __( 'Accept', 'axon-synapse' ) }
				</Button>
				<Button variant="tertiary" onClick={ onDiscard }>
					{ __( 'Discard', 'axon-synapse' ) }
				</Button>
			</div>
		</>
	);
}

function Section( { title, ai, source, hint, convert, context } ) {
	const id = useInstanceId( Section, 'axon-synapse-section' );
	const group = useRef();
	const job = ai.job?.section === title ? ai.job : null;
	// The button that had the focus is about to go.
	const close = ( action ) => () => {
		group.current.focus();
		action();
	};
	return (
		<PanelBody>
			<div
				ref={ group }
				role="group"
				aria-labelledby={ id }
				tabIndex={ -1 }
			>
				<h2 id={ id }>{ title }</h2>
				{ source ? (
					<div className="axon-synapse-editor__buttons">
						{ ACTIONS.map( ( [ action, label ] ) => (
							<Button
								key={ action }
								variant="secondary"
								size="compact"
								accessibleWhenDisabled
								disabled={ ai.job?.status === 'working' }
								onClick={ () =>
									ai.run( title, action, source, context )
								}
							>
								{ label }
							</Button>
						) ) }
					</div>
				) : (
					<p className="axon-synapse-editor__hint">{ hint }</p>
				) }
				{ convert && (
					<Button variant="secondary" onClick={ convert }>
						{ __( 'Convert to blocks', 'axon-synapse' ) }
					</Button>
				) }
				{ job?.status === 'working' && (
					<p>
						<Spinner />
						{ __( 'Synapse is on it…', 'axon-synapse' ) }
					</p>
				) }
				{ job?.status === 'ready' && (
					<Suggestion
						job={ job }
						onAccept={ close( ai.accept ) }
						onDiscard={ close( ai.discard ) }
					/>
				) }
				{ job?.status === 'error' && (
					<Notice status="error" onRemove={ close( ai.discard ) }>
						{ job.error }
					</Notice>
				) }
			</div>
		</PanelBody>
	);
}

/**
 * @param {Object} props
 * @param {Object} props.ai        Request in course (`useAi`).
 * @param {Object} props.context   Title of the post and code of its Synapse article.
 * @param {Object} props.selection `{ source }`, or `{ hint, convert? }` without one.
 * @param {Object} props.title     The same for the title.
 * @param {Object} props.excerpt   The same for the excerpt.
 */
export function Sections( { ai, context, selection, title, excerpt } ) {
	return (
		<div className="axon-synapse-editor">
			<Section
				title={ __( 'Selected text', 'axon-synapse' ) }
				ai={ ai }
				context={ context }
				{ ...selection }
			/>
			<Section
				title={ __( 'Title', 'axon-synapse' ) }
				ai={ ai }
				context={ context }
				{ ...title }
			/>
			<Section
				title={ __( 'Excerpt (meta description)', 'axon-synapse' ) }
				ai={ ai }
				context={ context }
				{ ...excerpt }
			/>
		</div>
	);
}
