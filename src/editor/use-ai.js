/**
 * One request to the AI at a time: ask, wait, and hold the suggestion until the
 * person accepts or discards it.
 */
import { speak } from '@wordpress/a11y';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import { askAi, getAi, messageOf } from '../api';

const EVERY = 1500;
const MAX_WAIT = 3 * 60 * 1000;

const wait = ( ms ) => new Promise( ( resolve ) => setTimeout( resolve, ms ) );

async function result( body, isCurrent ) {
	const { task_id: taskId } = await askAi( body );
	const start = Date.now();
	while ( isCurrent() && Date.now() - start < MAX_WAIT ) {
		await wait( EVERY );
		const answer = await getAi( taskId );
		if ( answer.status === 'done' ) {
			return answer.result.text;
		}
		if ( answer.status === 'error' ) {
			throw new Error( answer.error );
		}
	}
	throw new Error(
		__( 'The AI is taking too long. Try again.', 'axon-synapse' )
	);
}

/**
 * @typedef {Object} Source
 * @property {string}   target Kind of text: title, meta or fragment.
 * @property {string}   text   What the AI receives.
 * @property {Function} fit    Turns the answer into the text to write.
 * @property {Function} same   Whether the text is still the one that was sent.
 * @property {Function} write  Puts the new text in the editor.
 */

export function useAi() {
	const [ job, setJob ] = useState( null );
	const last = useRef( 0 );
	useEffect( () => () => void ( last.current = -1 ), [] );

	const run = async ( section, action, source, context ) => {
		const id = ++last.current;
		const isCurrent = () => last.current === id;
		setJob( { section, source, status: 'working' } );
		try {
			const text = source.fit(
				await result(
					{
						action,
						target: source.target,
						text: source.text,
						...context,
					},
					isCurrent
				)
			);
			if ( isCurrent() ) {
				setJob( { section, source, status: 'ready', text } );
				speak( __( 'Suggestion ready.', 'axon-synapse' ) );
			}
		} catch ( error ) {
			if ( isCurrent() ) {
				setJob( {
					section,
					status: 'error',
					error: messageOf( error ),
				} );
			}
		}
	};

	const discard = () => {
		last.current++;
		setJob( null );
	};

	const accept = () => {
		if ( ! job.source.same() ) {
			setJob( {
				section: job.section,
				status: 'error',
				error: __(
					'The text has changed since you asked, so it was left as it is. Ask again.',
					'axon-synapse'
				),
			} );
			return;
		}
		job.source.write( job.text );
		setJob( null );
	};

	return { job, run, accept, discard };
}
