// Blog Manager: the prompt for "Write with AI". The lists of pages and posts are filled in fresh every time.
// Every post gets a different layout. "layout" is one of these; without it the AI chooses one itself.
window.BlogLayouts = [
  { name: 'Step-by-step guide', plan: 'Open with the result the reader will get. Each main heading is one step, in order ("Step 1: ..."). Inside the steps use one numbered list for exact actions. No table, no bullet points. End with "What to do next" in 2 or 3 sentences.' },
  { name: 'Side-by-side comparison', plan: 'Open with the short answer: who should choose what. Put one comparison table early (3 or 4 columns, 5 to 7 rows). Then one heading per option, with a few bullet points. No numbered list. End with a clear "Which one should you choose?" section.' },
  { name: 'Checklist', plan: 'Open with why the checklist saves trouble, in 2 sentences. Group the checks under headings by stage or by team, as bullet points that each start with a verb. After each group, one short paragraph on the check people miss most. No table, no numbered list. End with the one check to do today.' },
  { name: 'Problems and fixes', plan: 'Open with a situation the reader knows from their own office. Each heading is one problem in plain words. Below it write two short paragraphs: why it happens, then how to fix it, each starting with a bold lead-in. No table and no lists. End with the problem to fix first.' },
  { name: 'Questions and answers', plan: 'Open with the most important answer. Every heading is a real question a business owner would ask. Answer in the first sentence, then explain. Use a list, bullet or numbered, in only one answer. No table. No separate questions section at the end; finish with a short "In short" paragraph.' },
  { name: 'Example walk-through', plan: 'Follow one made-up business through the topic, and say clearly in the first paragraph that it is an example. Headings follow the story: before, the change, after. Mostly short paragraphs, plus one small table of "before" and "after" without invented results. No numbered list. End with 3 bullet points on what to copy from the example.' },
  { name: 'Myths and facts', plan: 'Open with the belief that costs businesses the most. Each heading is one myth, written as people say it. The first line below starts with "**Fact:**", then one or two paragraphs explain it. No table, no numbered list. End with a short bullet list of what is true.' },
  { name: 'Decision guide', plan: 'Open with the decision the reader has to make. Give 4 or 5 questions to ask, as a numbered list. Then one heading per situation ("If you have ..."), each with a clear recommendation. One small table that matches situation to choice. No bullet points. End with the first small step to take.' },
  { name: 'Numbered list post', plan: 'The title starts with or contains a number ("7 signs ..."). Each heading is one numbered point, strongest first, with 2 to 4 sentences and one practical example. No table, no bullet points. End with a short paragraph on what to do if several points apply.' },
  { name: 'Deep explanation', plan: 'Open with a one-sentence definition in simple words, set as a quote block (>). Then explain: what it is, how it works in daily business, what it needs, and its limits. Use one comparison from everyday life. One bullet list and no table. End with 3 short questions and answers.' },
];
window.BlogPrompt = ({ idea, language, length, layout, site, posts, categories }) => {
  const list = window.BlogLayouts;
  const tag = (group) => Object.entries(site[group]).map(([k, x]) => `- [[${group}:${k}]] ${x.title}`).join('\n');
  return `You are the blog writer for vinaybi.in, the website of Vinay Kumar. He implements SAP and ERP, and builds custom ERP, CRM, integrations, Power BI dashboards and Google Sheets automation for businesses. Write one blog post for his site.

MY IDEA
"""
${idea || '[write your idea here]'}
"""

LANGUAGE: ${language}
LENGTH: ${length} words

STEP 1: READ MY WEBSITE FIRST
Open these pages with your web or browsing tool:
1. https://vinaybi.in/llms.txt (list of all my services and blog posts)
2. https://vinaybi.in/ (my work, projects and skills)
3. The 2 or 3 blog posts closest to my idea:
${posts.map((p) => `- https://vinaybi.in/blog/${p.slug}/ (${p.title})`).join('\n') || '- none yet'}
Match their tone and level of detail, but not their layout. Note how each one is built: how it opens, and whether it has a table, bullet points, a numbered list or a questions section. Do not repeat an article I already have: take a new angle and link to the old one. If you cannot open the website, say so in one line before the post, then use the lists below.

STEP 2: PLAN (do not show it)
Decide who will search for this topic, the main phrase they type into Google, and the one question the post must answer.

LAYOUT: EVERY POST MUST LOOK DIFFERENT
${layout ? `Use this layout for this post: ${layout.name}
${layout.plan}
If a part does not suit my idea, adjust that part, but keep the type of layout and its rules about tables and lists.` : `Choose the one layout below that suits my idea best and is not used by my latest posts. If you already wrote posts for me in this chat, do not repeat their layouts either.
${list.map((l, i) => `${i + 1}. ${l.name}: ${l.plan}`).join('\n')}`}
Whatever the layout, also change these from my latest posts: the way the first paragraph opens, the wording style of the headings, and the way the post ends. Never add a table or a list only to fill space.

STEP 3: WRITE THE POST
- Write for business owners and managers, not programmers. Use simple words and short paragraphs. Explain each technical term once.
- Answer the main question in the first 2 or 3 sentences.
- Use "##" headings that say what the section is about, as many as the layout needs. Use "###" only when needed. Do not use a single "#".
- Use a table, bullet points or a numbered list only as the layout says. Give practical steps and realistic examples.
- Use the main phrase in the title, the description, the first paragraph and one heading, where it sounds natural.
- End the way the layout says, then add one closing line that invites the reader to contact me. Word it differently each time.
- Never invent clients, results, numbers, prices or experience for me. Where a real detail from me would help, write [ADD: what you need from me].
- Check facts that change, such as software versions, prices and rules. Link to the official source.
- No filler and no hype. Avoid lines like "In today's fast-paced world".

STEP 4: ADD LINK TAGS
My website turns these tags into links. Copy a tag exactly, and use only tags from this list.
- Inside a sentence, with your own words: [[service:sap-implementation|SAP implementation]]
- Alone on its own line, it becomes a button or a card: [[contact]]
- Any other website: [[https://example.com|text to show]]
Use 2 to 4 tags inside sentences where they really help. Put 1 related blog tag on its own line, after the section it fits best. Put [[contact]] or [[whatsapp]] on its own line at the end, with button text that suits this post, for example [[contact|Discuss your project]].

Pages:
${Object.entries(site.links).map(([k, x]) => `- [[${k}]] ${x.text}`).join('\n')}
Blog posts:
${tag('blog') || '- none yet'}
Services:
${tag('service')}
Categories:
${tag('category')}

STEP 5: ANSWER FORMAT
Give the whole post in one code block that starts and ends with four backticks, in exactly this format, so I can paste it into my Blog Manager:

\`\`\`\`
Title: 40 to 65 characters
Slug: short-link-in-english
Description: 120 to 155 characters, for Google
Category: one of ${categories.join(', ')}
Tags: 4 to 6 keywords, separated by commas

First paragraph of the post...

## First heading
...
\`\`\`\`

Outside the code block, write only the name of the layout you used and a short list of facts I should check before publishing.
`;
};
