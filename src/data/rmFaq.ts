// Questions and answers for the real estate marketing offer, in one place.
// The offer page shows all of them; its sub pages (how it works, compare, lead capture) show the ones that fit.
// Answers are HTML. Each has a short key so a page can pick the ones it wants.
export interface RmFaq { k: string; q: string; a: string }
export const rmFaq: RmFaq[] = [
  { k: 'time', q: "How much time will this require from my team?", a: "<p>Approximately 90 minutes of filming each month.</p><p>We handle research, scripting, editing, publishing, lead capture and reporting. Initial onboarding, approvals and occasional strategy discussions require some additional time.</p>" },
  { k: 'content', q: "How much content will we receive?", a: "<p>One existing real estate client generates 70+ unique short-form videos and three long-form videos from approximately 90 minutes of filming each month.</p><p>Your package also includes 3 blogs a week. Production volume depends on your footage and strategy.</p>" },
  { k: 'interest', q: "What happens when someone expresses interest?", a: "<p>Deepvine automatically engages interested prospects through supported channels, collects their information and routes it into your CRM.</p><p>Your agents receive the available contact details, source, intent and timeline so they can follow up.</p>" },
  { k: 'crm', q: "Will Deepvine work with our existing CRM?", a: "<p>We integrate with Follow Up Boss and evaluate other CRM platforms for compatibility before you commit.</p><p>We confirm any required software and additional costs upfront.</p>" },
  { k: 'working', q: "How will I know if it\u2019s working?", a: "<p>Every month, you receive two reports showing content performance, engagement, captured leads and which topics are generating inquiries where attribution is available.</p><p>You also see what we recommend for the following month and why.</p>" },
  { k: 'guarantee', q: "Do you guarantee leads, AI rankings or closed transactions?", a: "<p>No. Results depend on your market, competition, platform behavior and your team\u2019s sales follow-up.</p><p>We commit to managing your system, providing transparent reporting and continuously improving your strategy based on actual performance.</p>" },
  { k: 'build', q: "Why not build this ourselves?", a: "<p>Running real estate marketing this way takes search research, content strategy, video editing, AI setup, automation, CRM integration and reporting, plus someone to manage all of it every week.</p><p>Deepvine brings those together in one managed service, so your team stays focused on selling real estate.</p>" },
];

// The answers a page asks for, in the order it asks
export const pickFaq = (...keys: string[]) => keys.map((k) => rmFaq.find((f) => f.k === k)!).filter(Boolean);
