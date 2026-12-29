/**
 * The Synapse symbol, as in the panel (`favicon.svg`) and the WordPress menu
 * (`Copilot::menu_icon()`).
 */
import { Path, Rect, SVG } from '@wordpress/primitives';

export function SynapseIcon() {
	return (
		<SVG viewBox="2 2 20 20" width="24" height="24" fill="currentColor">
			<Path d="M6,9A3,3,0,1,1,9,6,3,3,0,0,1,6,9ZM6,5A1,1,0,1,0,7,6,1,1,0,0,0,6,5Z" />
			<Path d="M12,15a3,3,0,1,1,3-3A3,3,0,0,1,12,15Zm0-4a1,1,0,1,0,1,1A1,1,0,0,0,12,11Z" />
			<Path d="M18,9a3,3,0,1,1,3-3A3,3,0,0,1,18,9Zm0-4a1,1,0,1,0,1,1A1,1,0,0,0,18,5Z" />
			<Path d="M18,21a3,3,0,1,1,3-3A3,3,0,0,1,18,21Zm0-4a1,1,0,1,0,1,1A1,1,0,0,0,18,17Z" />
			<Path d="M6,21a3,3,0,1,1,3-3A3,3,0,0,1,6,21Zm0-4a1,1,0,1,0,1,1A1,1,0,0,0,6,17Z" />
			<Rect
				height="4.83"
				transform="translate(-3.73 9) rotate(-45)"
				width="2"
				x="8"
				y="6.59"
			/>
			<Rect
				height="2"
				transform="translate(-1.97 13.24) rotate(-45)"
				width="4.83"
				x="12.59"
				y="8"
			/>
			<Rect
				height="2"
				transform="translate(-7.97 10.76) rotate(-45)"
				width="4.83"
				x="6.59"
				y="14"
			/>
			<Rect
				height="4.83"
				transform="translate(-6.21 15) rotate(-45)"
				width="2"
				x="14"
				y="12.59"
			/>
		</SVG>
	);
}
