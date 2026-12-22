// Price of the real estate marketing offer, in one place.
// Read by the offer section (components/RmOffer.astro) and by the Pricing page's heading and description.
export const rmOffer = {
  monthly: '$997',   // per month
  setup: '$500',     // one time
};

// What is included, one row per agent in the Solution section (same four names, same order).
export const includedRows = [
  { t: 'Market Research & Strategy', d: 'AI-researched topics, scripts and hooks tailored to your market.' },
  { t: 'Content Creation & Distribution', d: 'Long and short form video editing from your footage, publishing across six social media platforms and 3 blogs a week.' },
  { t: 'Lead Generation & Conversion', d: 'Two lead funnels of your choice, buyer or seller, each with its own landing page. Automatic replies to comments and DMs, with every lead captured in your CRM.' },
  { t: 'Performance & Optimization', d: 'Two monthly executive reports showing what worked, what generated inquiries and what to create next.' },
];
