/**
 * Synapse in the classic editor: a button next to «Add Media», which WordPress keeps in
 * view while scrolling, and a panel with the same actions as the block editor sidebar.
 */
import {
	createPortal,
	createRoot,
	useEffect,
	useRef,
	useState,
} from '@wordpress/element';
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';

import { Sections, TITLE_MAX } from '../editor/sections';
import { SynapseIcon } from '../editor/synapse-icon';
import { useAi } from '../editor/use-ai';
import { getField, getSelection, useFormChanges } from './sources';
import './classic.css';

const PANEL = 'axon-synapse-classic-panel';
const root = document.getElementById( 'axon-synapse-classic' );

function Panel( { ai, onClose } ) {
	const panel = useRef();
	useFormChanges();
	useEffect( () => panel.current.focus(), [] );
	useEffect( () => {
		const element = panel.current;
		const onKey = ( event ) => event.key === 'Escape' && onClose();
		element.addEventListener( 'keydown', onKey );
		return () => element.removeEventListener( 'keydown', onKey );
	}, [ onClose ] );
	const title = document.getElementById( 'title' )?.value ?? '';
	return (
		<div
			ref={ panel }
			id={ PANEL }
			className="axon-synapse-classic"
			role="region"
			aria-label={ __( 'Synapse', 'axon-synapse' ) }
			tabIndex={ -1 }
		>
			<div className="axon-synapse-classic__header">
				<SynapseIcon />
				<strong>{ __( 'Synapse', 'axon-synapse' ) }</strong>
				<Button variant="tertiary" size="compact" onClick={ onClose }>
					{ __( 'Close', 'axon-synapse' ) }
				</Button>
			</div>
			<Sections
				ai={ ai }
				context={ {
					title: title.slice( 0, TITLE_MAX ),
					code: root.dataset.article || undefined,
				} }
				selection={ getSelection() }
				title={ getField( 'title', 'title' ) }
				excerpt={ getField( 'excerpt', 'meta' ) }
			/>
		</div>
	);
}

/** The request lives here so that closing the panel does not lose the suggestion. */
function Synapse() {
	const ai = useAi();
	const button = useRef();
	const [ isOpen, setIsOpen ] = useState( false );
	const close = () => {
		setIsOpen( false );
		button.current.focus();
	};
	return (
		<>
			<button
				ref={ button }
				type="button"
				className="button"
				aria-expanded={ isOpen }
				aria-controls={ isOpen ? PANEL : undefined }
				onClick={ () => ( isOpen ? close() : setIsOpen( true ) ) }
			>
				<SynapseIcon />
				{ __( 'Synapse', 'axon-synapse' ) }
			</button>
			{ isOpen &&
				createPortal(
					<Panel ai={ ai } onClose={ close } />,
					document.body
				) }
		</>
	);
}

if ( root ) {
	createRoot( root ).render( <Synapse /> );
}
