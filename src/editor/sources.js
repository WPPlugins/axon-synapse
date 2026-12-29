/**
 * The texts of the post the AI can work on: the selection, the title and the excerpt.
 */
import { serialize } from '@wordpress/blocks';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { store as editorStore } from '@wordpress/editor';
import { __ } from '@wordpress/i18n';
import { create, insert, slice, toHTMLString } from '@wordpress/rich-text';

import { toBlocks } from './blocks';
import { fit } from './text';

const TEXT_BLOCKS = [ 'core/paragraph', 'core/heading', 'core/list-item' ];
const contentOf = ( block ) => String( block?.attributes.content ?? '' );

/**
 * Selected part of a block's text, without the spaces around it; null for all of it.
 *
 * @param {Object} block Selected block.
 * @param {Object} start Start of the selection.
 * @param {Object} end   End of the selection.
 */
function selectedPart( block, start, end ) {
	const inside = [ start, end ].every(
		( p ) => p.clientId === block.clientId && p.attributeKey === 'content'
	);
	if ( ! inside || start.offset === end.offset ) {
		return null;
	}
	const value = create( { html: contentOf( block ) } );
	let from = Math.min( start.offset, end.offset );
	let to = Math.max( start.offset, end.offset );
	const text = value.text.slice( from, to );
	from += text.length - text.trimStart().length;
	to -= text.length - text.trimEnd().length;
	return from < to ? { value, from, to } : null;
}

/**
 * The selected text: `{ source }`, or `{ hint, convert? }` when the AI cannot work on it.
 */
export function useSelection() {
	const registry = useRegistry();
	const { block, start, end } = useSelect( ( select ) => {
		const editor = select( blockEditorStore );
		return {
			block: editor.getSelectedBlock(),
			start: editor.getSelectionStart(),
			end: editor.getSelectionEnd(),
		};
	}, [] );
	const { replaceBlocks, updateBlockAttributes } =
		useDispatch( blockEditorStore );

	if ( block?.name === 'core/freeform' ) {
		return {
			hint: __(
				'This article is a single block. Convert it to blocks to work on each paragraph.',
				'axon-synapse'
			),
			convert: () =>
				replaceBlocks( block.clientId, toBlocks( serialize( block ) ) ),
		};
	}
	const html = contentOf( block );
	if ( ! TEXT_BLOCKS.includes( block?.name ) || ! html.trim() ) {
		return {
			hint: __(
				'Select a paragraph, a heading or a list item, or part of its text.',
				'axon-synapse'
			),
		};
	}
	if ( html.includes( 'data-fn=' ) ) {
		return {
			hint: __(
				'This text has a footnote, which the AI could break. Edit it by hand.',
				'axon-synapse'
			),
		};
	}

	const { clientId } = block;
	const part = selectedPart( block, start, end );
	const text = part
		? toHTMLString( { value: slice( part.value, part.from, part.to ) } )
		: html;
	return {
		source: {
			target: 'fragment',
			text,
			fit: ( result ) => fit( text, result ),
			same: () =>
				contentOf(
					registry.select( blockEditorStore ).getBlock( clientId )
				) === html,
			write: ( result ) =>
				updateBlockAttributes( clientId, {
					content: part
						? toHTMLString( {
								value: insert(
									part.value,
									create( { html: result } ),
									part.from,
									part.to
								),
						  } )
						: result,
				} ),
		},
	};
}

/**
 * A plain text field of the post.
 *
 * @param {string} field  Post attribute: title or excerpt.
 * @param {string} target How the AI calls it: title or meta.
 */
export function useField( field, target ) {
	const registry = useRegistry();
	const text = useSelect(
		( select ) => select( editorStore ).getEditedPostAttribute( field ),
		[ field ]
	);
	const { editPost } = useDispatch( editorStore );
	if ( ! text?.trim() ) {
		return {
			hint: __( 'It is empty. Write it first.', 'axon-synapse' ),
		};
	}
	return {
		source: {
			target,
			text,
			fit: ( result ) => result,
			same: () =>
				registry
					.select( editorStore )
					.getEditedPostAttribute( field ) === text,
			write: ( result ) => editPost( { [ field ]: result } ),
		},
	};
}
