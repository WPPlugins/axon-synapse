/**
 * Synapse in the post editor: quick AI actions on the selection, the title and the
 * excerpt. A suggestion only changes the post when it is accepted, and the post is
 * only saved with WordPress' own button.
 */
import { useSelect } from '@wordpress/data';
import * as editPost from '@wordpress/edit-post';
import * as editor from '@wordpress/editor';
import { __ } from '@wordpress/i18n';
import { registerPlugin } from '@wordpress/plugins';

import { Sections, TITLE_MAX } from './sections';
import { useField, useSelection } from './sources';
import { SynapseIcon } from './synapse-icon';
import { useAi } from './use-ai';

// WordPress 6.5 still has it in `edit-post`.
const PluginSidebar = editor.PluginSidebar ?? editPost.PluginSidebar;

/** Title of the post and, if it came from Synapse, the code of its article. */
function useContext() {
	return useSelect( ( select ) => {
		const { getEditedPostAttribute } = select( editor.store );
		return {
			title: ( getEditedPostAttribute( 'title' ) ?? '' ).slice(
				0,
				TITLE_MAX
			),
			code:
				getEditedPostAttribute( 'meta' )?._synapse_article || undefined,
		};
	}, [] );
}

function Sidebar( { ai } ) {
	return (
		<Sections
			ai={ ai }
			context={ useContext() }
			selection={ useSelection() }
			title={ useField( 'title', 'title' ) }
			excerpt={ useField( 'excerpt', 'meta' ) }
		/>
	);
}

/** The request lives here so that closing the sidebar does not lose the suggestion. */
function SynapsePlugin() {
	const ai = useAi();
	return (
		<PluginSidebar
			name="ai"
			title={ __( 'Synapse', 'axon-synapse' ) }
			icon={ <SynapseIcon /> }
		>
			<Sidebar ai={ ai } />
		</PluginSidebar>
	);
}

registerPlugin( 'axon-synapse', { render: SynapsePlugin } );
