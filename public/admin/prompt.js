// Blog Manager: the prompt for "Write with AI". The lists of pages and posts are filled in fresh every time.
window.BlogPrompt = ({ idea, language, length, site, posts, categories }) => {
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
Match their tone, heading style and level of detail. Do not repeat an article I already have: take a new angle and link to the old one. If you cannot open the website, say so in one line before the post, then use the lists below.

STEP 2: PLAN (do not show it)
Decide who will search for this topic, the main phrase they type into Google, and the one question the post must answer.

STEP 3: WRITE THE POST
- Write for business owners and managers, not programmers. Use simple words and short paragraphs. Explain each technical term once.
- Answer the main question in the first 2 or 3 sentences.
- Use 4 to 7 "##" headings that say what the section is about. Use "###" only when needed. Do not use a single "#".
- Use lists or a small table where they are easier to read than a paragraph. Give practical steps and realistic examples.
- Use the main phrase in the title, the description, the first paragraph and one heading, where it sounds natural.
- End with 3 to 4 short questions and answers under "## Common questions", then one closing line that invites the reader to contact me.
- Never invent clients, results, numbers, prices or experience for me. Where a real detail from me would help, write [ADD: what you need from me].
- Check facts that change, such as software versions, prices and rules. Link to the official source.
- No filler and no hype. Avoid lines like "In today's fast-paced world".

STEP 4: ADD LINK TAGS
My website turns these tags into links. Copy a tag exactly, and use only tags from this list.
- Inside a sentence, with your own words: [[service:sap-implementation|SAP implementation]]
- Alone on its own line, it becomes a button or a card: [[contact]]
- Any other website: [[https://example.com|text to show]]
Use 2 to 4 tags inside sentences where they really help. Put 1 related blog tag on its own line in the middle. Put [[contact|Discuss your project]] or [[whatsapp]] on its own line at the end.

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

Outside the code block, write only a short list of facts I should check before publishing.
`;
};
