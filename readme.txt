=== AxonSynapse ===
Contributors: axonsynapse
Tags: ai, seo, content, drafts, editorial
Requires at least: 6.5
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 0.4.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Decide what Synapse writes for your blog, review its articles as drafts and improve your text with AI, without leaving WordPress.

== Description ==

AxonSynapse connects your blog with [Synapse](https://www.axon-synapse.com), a service that researches topics and writes SEO articles for your site.

**You need a Synapse account with a paid plan.** The plugin is the WordPress side of that service: without an account it does nothing on its own.

With the plugin connected you can:

* **Manage your topic queue.** See what will be written next and why, write a topic next, discard it or propose your own.
* **Review every article before it goes live.** Articles arrive as drafts. While the plugin is connected, Synapse does not publish them: you do.
* **Decide what happens when you trash a draft.** Never write about it, leave it for later or discard only that topic.
* **Use AI in the editor.** Improve, shorten, expand, simplify or correct the selected text, the title or the excerpt, in the block editor and in the classic editor. Nothing changes until you accept it.
* **See a summary on your Dashboard.** Next articles, waiting drafts and search clicks.

The plugin is in English and ready to be translated. It adds nothing to the public side of your site.

== Installation ==

1. In Synapse, connect your WordPress site in **Ajustes > Conexiones**. Synapse uses that connection to save the drafts.
2. In WordPress, install and activate the plugin.
3. Open **Settings > Synapse** and click **Connect with Synapse**.
4. Sign in to Synapse, choose the blog that matches this site and approve the connection.

You need to be an administrator in WordPress, and an owner or administrator of the Synapse account.

== External services ==

This plugin relies on Synapse, a service of Axon Growth SLU, at https://app.axon-synapse.com. Topics, articles and AI suggestions are produced there. Nothing is sent until an administrator connects the site.

**What is sent, and when**

* When you connect: the address of your site and a one-time code. Your browser opens Synapse so that you can approve it.
* When you open the Synapse screen or the Dashboard: a request for your queue, or for the summary.
* When you change the queue or send a suggestion: the topic, the words or the text you wrote.
* When you publish or trash a draft written by Synapse: its identifier and, if published, its address.
* When you use the AI in the editor: the text you want to change, the action you chose, the title of the post and, in articles written by Synapse, their identifier.
* When you disconnect or uninstall: a request to revoke the key.

Every request also carries the key of this site, the plugin version and the username of the person who is signed in to WordPress. As in any request WordPress makes, the address of your site and your WordPress version are included.

Synapse processes the text you send to the AI with its own AI providers, listed here: https://app.axon-synapse.com/legal/subencargados

* Terms of use: https://app.axon-synapse.com/legal/terminos
* Privacy policy: https://app.axon-synapse.com/legal/privacidad

== Frequently Asked Questions ==

= Is it free? =

The plugin is free. The service is not: it needs a paid Synapse plan.

= Will my articles still be published automatically? =

No. While the plugin is connected, every article waits as a draft until you publish it. If you disconnect it, Synapse goes back to publishing as before.

= Who can use it? =

People who can edit posts see the queue. To change it, they need to be able to publish posts. Only administrators can connect or disconnect the site.

= Where is the key stored? =

In your database, encrypted, and it is never sent to the browser. You can revoke it from WordPress or from Synapse at any time.

= What happens when I uninstall it? =

The plugin revokes the key and deletes its options. Your drafts and posts stay where they are.

= Where is the source code of the scripts? =

In the `src` folder of the plugin. The files in `build` are compiled from it with `@wordpress/scripts`; React and the components come from WordPress. The entry points are `src/index.js` (copilot), `src/editor/index.js` (editor) and `src/classic/index.js` (classic), and `react/jsx-runtime` is replaced by `src/jsx-runtime.js` to support WordPress 6.5.

== Screenshots ==

1. The topic queue: what will be written next, and why.
2. Synapse drafts in the list of posts.
3. AI in the block editor, with a suggestion to accept or discard.
4. AI in the classic editor.
5. The connection screen.

== Changelog ==

= 0.4.0 =
* First version in the WordPress.org directory: topic queue, drafts, Dashboard summary and AI in the block and classic editors.
