/**
 * The texts of the classic editor the AI can work on: the selection (Visual and Code
 * tabs), the title and the excerpt. The form is WordPress' own, so it is read as it is.
 */
import { useEffect, useReducer } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import { fit, fitBlocks, parse } from '../editor/text';

const ID = 'content';
const TEXT_TAGS = [
	...[ 'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6' ],
	...[ 'UL', 'OL', 'BLOCKQUOTE' ],
];
const BLOCKS = 'p, h1, h2, h3, h4, h5, h6, ul, ol, li, blockquote, div';
// What Synapse would not give back as it was, or has no text to work on.
const NOT_TEXT =
	'img, figure, table, iframe, video, audio, object, embed, script, style, pre, form, hr, [data-fn], [contenteditable="false"]';
const EVENTS =
	'NodeChange SelectionChange SetContent input keyup mouseup init show hide undo redo';

const notText = () => ( {
	hint: __(
		'Select only text: the AI does not work on images, tables or cut HTML tags.',
		'axon-synapse'
	),
} );
const nothing = () => ( {
	hint: __( 'Select some text in the editor.', 'axon-synapse' ),
} );

/** The Visual tab, if it is the one on screen. */
function visualEditor() {
	const editor = window.tinymce?.get( ID );
	return editor?.initialized && ! editor.isHidden() ? editor : null;
}

/** Renders again when the selection or the texts of the form change. */
export function useFormChanges() {
	const [ , refresh ] = useReducer( ( n ) => n + 1, 0 );
	useEffect( () => {
		const watched = new Set();
		const watch = ( editor ) => {
			if ( editor?.id === ID && ! watched.has( editor ) ) {
				watched.add( editor );
				editor.on( EVENTS, refresh );
			}
		};
		const onAdd = ( event ) => watch( event.editor );
		const { tinymce } = window;
		watch( tinymce?.get( ID ) );
		tinymce?.on( 'AddEditor', onAdd );
		document.addEventListener( 'selectionchange', refresh );
		document.addEventListener( 'input', refresh );
		return () => {
			watched.forEach( ( editor ) => editor.off( EVENTS, refresh ) );
			tinymce?.off( 'AddEditor', onAdd );
			document.removeEventListener( 'selectionchange', refresh );
			document.removeEventListener( 'input', refresh );
		};
	}, [] );
}

/**
 * The part of a range that has text, without the spaces around it. A triple click also
 * selects the start of the next paragraph.
 *
 * @param {Range} range Selection of the editor.
 */
function textOf( range ) {
	const root = range.commonAncestorContainer;
	const walker = root.ownerDocument.createTreeWalker(
		root,
		window.NodeFilter.SHOW_TEXT
	);
	const out = root.ownerDocument.createRange();
	let found = false;
	let node = root.nodeType === 3 ? root : walker.nextNode();
	for ( ; node; node = walker.nextNode() ) {
		if ( ! range.intersectsNode( node ) ) {
			continue;
		}
		const from = node === range.startContainer ? range.startOffset : 0;
		const to =
			node === range.endContainer ? range.endOffset : node.data.length;
		const text = node.data.slice( from, to );
		if ( ! text.trim() ) {
			continue;
		}
		if ( ! found ) {
			out.setStart( node, from + text.length - text.trimStart().length );
			found = true;
		}
		out.setEnd( node, to - ( text.length - text.trimEnd().length ) );
	}
	return found ? out : null;
}

/**
 * Takes in whole links, and the tags whose text is all selected: a link cannot go
 * inside another, and an empty tag would be left behind.
 *
 * @param {Range}   range Range inside one block.
 * @param {Element} block That block.
 */
function widen( range, block ) {
	const parents = ( node ) => {
		const list = [];
		for (
			let el = node.parentElement;
			el && el !== block && block.contains( el );
			el = el.parentElement
		) {
			list.push( el );
		}
		return list;
	};
	const between = ( el, isStart ) => {
		const rest = range.cloneRange();
		rest.selectNodeContents( el );
		if ( isStart ) {
			rest.setEnd( range.startContainer, range.startOffset );
		} else {
			rest.setStart( range.endContainer, range.endOffset );
		}
		return rest.toString().replace( /\ufeff/g, '' );
	};
	const starts = parents( range.startContainer );
	const ends = parents( range.endContainer );
	for ( const el of starts ) {
		const all = ! el.contains( range.endContainer ) || ! between( el );
		if ( el.tagName === 'A' || ( all && ! between( el, true ) ) ) {
			range.setStartBefore( el );
		}
	}
	for ( const el of ends ) {
		const all = ! el.contains( range.startContainer );
		if ( el.tagName === 'A' || ( all && ! between( el ) ) ) {
			range.setEndAfter( el );
		}
	}
}

/**
 * Child of the body of the editor that holds a node.
 *
 * @param {Node}    node Node of the text.
 * @param {Element} body Body of the editor.
 */
function topOf( node, body ) {
	while ( node.parentNode !== body ) {
		node = node.parentNode;
	}
	return node;
}

/**
 * Whether these nodes are only paragraphs, headings, lists and quotes.
 *
 * @param {Node[]} nodes Sibling nodes.
 */
const areTexts = ( nodes ) =>
	nodes.every( ( node ) =>
		node.nodeType === 3
			? ! node.data.trim()
			: TEXT_TAGS.includes( node.tagName )
	);

function visualSelection( editor ) {
	const body = editor.getBody();
	const selection = editor.selection.getRng();
	if (
		selection.collapsed ||
		! body.contains( selection.commonAncestorContainer )
	) {
		return nothing();
	}
	const range = textOf( selection );
	if ( ! range ) {
		return nothing();
	}

	const blockOf = ( node ) =>
		editor.dom.getParent( node, editor.dom.isBlock ) ?? body;
	const block = blockOf( range.startContainer );
	let blocks = block !== blockOf( range.endContainer );
	if ( ! blocks ) {
		widen( range, block );
		blocks = !! range.cloneContents().querySelector( BLOCKS );
	}
	if ( blocks ) {
		// Across paragraphs, whole paragraphs: half of one cannot be joined back.
		const first = topOf( range.startContainer, body );
		const last = topOf( range.endContainer, body );
		const nodes = [ ...body.childNodes ];
		if (
			! areTexts(
				nodes.slice( nodes.indexOf( first ), nodes.indexOf( last ) + 1 )
			)
		) {
			return notText();
		}
		range.setStartBefore( first );
		range.setEndAfter( last );
	}
	if ( range.cloneContents().querySelector( NOT_TEXT ) ) {
		return notText();
	}

	const read = () => {
		const box = editor.getDoc().createElement( 'div' );
		box.append( range.cloneContents() );
		return editor.serializer
			.serialize( box, {
				getInner: true,
				no_events: true,
				forced_root_block: false,
			} )
			.trim();
	};
	const text = read();
	return {
		source: {
			target: 'fragment',
			text,
			fit: ( result ) => ( blocks ? fitBlocks : fit )( text, result ),
			// The range follows what is written elsewhere, and is empty if the
			// editor loaded the text again.
			same: () => visualEditor() === editor && read() === text,
			write: ( result ) => {
				editor.undoManager.transact( () => {
					const fragment = range.createContextualFragment( result );
					range.deleteContents();
					range.insertNode( fragment );
					editor.selection.setRng( range );
				} );
				editor.nodeChanged();
			},
		},
	};
}

/**
 * Writes in a field as if it was typed: Ctrl+Z works and WordPress sees the change.
 *
 * @param {HTMLElement} field Input or text area.
 * @param {number}      from  Start of the text to replace.
 * @param {number}      to    End of the text to replace.
 * @param {string}      text  New text.
 */
function type( field, from, to, text ) {
	const { ownerDocument } = field;
	const { activeElement } = ownerDocument;
	field.focus( { preventScroll: true } );
	field.setSelectionRange( from, to );
	// A hidden field does not take the focus: the text would go somewhere else.
	const typed =
		ownerDocument.activeElement === field &&
		ownerDocument.execCommand( 'insertText', false, text );
	if ( ! typed ) {
		field.setRangeText( text, from, to, 'end' );
		field.dispatchEvent( new window.Event( 'input', { bubbles: true } ) );
	}
	activeElement?.focus( { preventScroll: true } );
}

/**
 * Whether some HTML has an open tag without its end, or the other way round.
 *
 * @param {string} html Part of the text in the Code tab.
 */
function isCut( html ) {
	const open = [];
	for ( const [ , end, tag, self ] of html.matchAll(
		/<(\/?)([a-z][\w-]*)[^<>]*?(\/?)>/gi
	) ) {
		const name = tag.toLowerCase();
		if ( self || [ 'br', 'img', 'hr' ].includes( name ) ) {
			continue;
		}
		if ( ! end ) {
			open.push( name );
		} else if ( open.pop() !== name ) {
			return true;
		}
	}
	return open.length > 0 || /<[^>]*$/.test( html );
}

function codeSelection( field ) {
	const { value } = field;
	let { selectionStart: from, selectionEnd: to } = field;
	const trim = () => {
		const part = value.slice( from, to );
		from += part.length - part.trimStart().length;
		to = from + part.trim().length;
	};
	trim();
	if ( from >= to ) {
		return nothing();
	}
	if ( value.slice( from, to ).includes( '\n\n' ) ) {
		const before = value.lastIndexOf( '\n\n', from );
		const after = value.indexOf( '\n\n', to );
		from = before < 0 ? 0 : before;
		to = after < 0 ? value.length : after;
		trim();
	}
	const raw = value.slice( from, to );
	const insideTag =
		from > 0 &&
		value.lastIndexOf( '<', from - 1 ) > value.lastIndexOf( '>', from - 1 );
	if ( insideTag || raw.includes( '<!--' ) || isCut( raw ) ) {
		return notText();
	}

	// Without `<p>`, a blank line separates paragraphs and a line break is a `<br>`.
	const isPlain = ! /<(p|br)\b/i.test( raw );
	const blocks =
		raw.includes( '\n\n' ) || !! parse( raw ).querySelector( BLOCKS );
	let text = raw;
	if ( isPlain ) {
		text = blocks
			? window.switchEditors.wpautop( raw ).trim()
			: raw.replace( /\n/g, '<br />' );
	}
	const body = parse( text );
	if (
		body.querySelector( NOT_TEXT ) ||
		( blocks && ! areTexts( [ ...body.childNodes ] ) )
	) {
		return notText();
	}
	return {
		source: {
			target: 'fragment',
			text,
			fit: ( result ) => {
				const html = ( blocks ? fitBlocks : fit )( text, result );
				return isPlain
					? window.switchEditors.pre_wpautop( html ).trim()
					: html;
			},
			same: () => isOnScreen( field ) && field.value === value,
			write: ( result ) => type( field, from, to, result ),
		},
	};
}

const isOnScreen = ( field ) => field.offsetParent !== null;

/** The selected text: `{ source }`, or `{ hint }` when the AI cannot work on it. */
export function getSelection() {
	const editor = visualEditor();
	if ( editor ) {
		return visualSelection( editor );
	}
	const field = document.getElementById( ID );
	return field && isOnScreen( field ) ? codeSelection( field ) : nothing();
}

/**
 * A plain text field of the form.
 *
 * @param {string} id     Id of the field: title or excerpt.
 * @param {string} target How the AI calls it: title or meta.
 */
export function getField( id, target ) {
	const field = document.getElementById( id );
	const text = field?.value ?? '';
	if ( ! text.trim() ) {
		return {
			hint: __( 'It is empty. Write it first.', 'axon-synapse' ),
		};
	}
	return {
		source: {
			target,
			text,
			fit: ( result ) => result,
			same: () => field.value === text,
			write: ( result ) => type( field, 0, text.length, result ),
		},
	};
}
