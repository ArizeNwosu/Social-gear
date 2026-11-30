/* Manufacturing Radar data, reused from case-studies/manufacturing-radar.html.
   Reviewed Nov 29, 2026 (America/Los_Angeles). AeroVironment and PennyMac facts
   were updated from later public sources. All other leads and the Calabasas
   building-fit table are kept from the Nov 2, 2026 snapshot.
*/
const STATS=[
  {n:"10–15 → 0",t:"Marketed buildings near Long Beach Airport, Sept 2025 to Mar 2026",u:"https://www.bisnow.com/los-angeles/news/industrial/los-angeles-aerospace-defense-leasing-real-estate-long-beach-south-bay-133483",s:"Bisnow"},
  {n:"1.4M SF",t:"Leased by aerospace & defense in 11 of the largest South Bay deals, 2025",u:"https://therealdeal.com/la/2026/03/09/aerospace-defense-real-estate-tight-in-southern-california/",s:"The Real Deal"},
  {n:"34%",t:"Share of $12B in 2025 LA venture capital that went to aerospace & defense",u:"https://therealdeal.com/la/2026/03/09/aerospace-defense-real-estate-tight-in-southern-california/",s:"The Real Deal"},
  {n:"~2×",t:"Santa Clarita Valley aerospace jobs since 2020; 1,400+ added last year",u:"https://www.costar.com/article/2094940378/this-deal-shows-how-aerospace-demand-is-spilling-into-los-angeles-suburbs",s:"CoStar"},
  {n:"~430K SF",t:"Leased by AeroVironment in Simi Valley and Moorpark, consolidating to a new campus by 2029",u:"https://www.simivalleyacorn.com/articles/defense-contractor-exchanges-one-east-county-city-for-another/",s:"Simi Valley Acorn"}
];

// type: expand = growing now, backfill = space coming back to market, watch = context
const LEADS=[
 {id:"av",cut:"in-market",name:"AeroVironment",what:"Military drones and defense tech",type:"backfill",score:92,base:"Simi Valley + Moorpark",
  facts:["Announced Aug 24, 2026: a planned $100 million investment in a company-owned campus on approximately 20 acres in Moorpark, including the property at 6101 Condor Drive","The company said it closed on the primary property in its fiscal second quarter and will bring together teams from five leased Southern California locations","Currently leases ~280,000 SF in Simi Valley and ~150,000 SF in Moorpark","Renovation and construction are expected to begin in fiscal 2028, with the campus fully operational in 2029"],
  inf:["Up to ~430K SF of East Ventura County industrial and flex space could come back to market around 2029: a multi-year listing and backfill opportunity for whoever reps those landlords","Their suppliers may want to be near the new campus"],
  need:"Landlord side: backfill strategy for the buildings they leave",angle:"Approach the owners of AeroVironment's five leased buildings now, years before the space comes back.",
  src:[["AeroVironment","https://investor.avinc.com/news-releases/news-release-details/av-invest-100-million-new-unified-campus-southern-california"],["Pacific Coast Business Times","https://www.pacbiztimes.com/2026/08/31/aerovironment-commits-100m-to-new-moorpark-campus/"],["Simi Valley Acorn","https://www.simivalleyacorn.com/articles/defense-contractor-exchanges-one-east-county-city-for-another/"]]},
 {id:"pm",cut:"in-market",name:"PennyMac",what:"Mortgage lender",type:"expand",score:85,base:"6101 Condor Dr, Moorpark",
  facts:["Its Moorpark property is part of AeroVironment's new campus","The City of Simi Valley has identified the former Bank of America building at 450 American Street as PennyMac's destination","City officials have said the move would preserve more than 1,000 jobs, with a target opening in early 2027"],
  inf:["A large office requirement in Simi Valley, now with a published street address","The city-reported early 2027 opening is earlier than AeroVironment's 2028 construction start, so the two moves may not happen on the same clock"],
  need:"Large office for ~1,000+ people in Simi Valley",angle:"An office deal created by a manufacturing deal: worth a call to their real estate lead.",
  src:[["The Simi Valley Ledger","https://thesimivalleyledger.com/simi-valleys-economy-is-growing-with-whole-foods-a-filming-boom-and-plans-for-a-new-islamic-center"],["Simi Valley Acorn","https://www.simivalleyacorn.com/articles/simi-full-steam-ahead-on-economic-development/"],["Simi Valley Acorn","https://www.simivalleyacorn.com/articles/defense-contractor-exchanges-one-east-county-city-for-another/"]]},
 {id:"chaos",cut:"spillover",name:"CHAOS Industries",what:"Radar, sensor, effector and network systems",type:"expand",score:84,base:"Hawthorne, El Segundo, Hermosa Beach",
  facts:["Opened a 100,000 SF HQ in El Segundo, Sept 2026, built for ~450+ people","LA County footprint already over 235,000 SF across manufacturing and office sites","Raised $510M in Nov 2025; more than $1B raised since 2022","CEO: \"CHAOS is growing at a rapid pace\"; recently acquired Atropos Group"],
  inf:["South Bay supply is gone, so the next production site may have to go north, to the Valley, Santa Clarita or Ventura","High-power, secure space is the spec"],
  need:"Next manufacturing site, likely 100K+ SF",angle:"Get in front of their real estate lead with a short list of Valley and Santa Clarita buildings that meet defense specs.",
  src:[["City of El Segundo","https://content.govdelivery.com/accounts/CAELSEGUNDO/bulletins/42bd112"],["California Gazette","https://cagazette.com/los-angeles-defense-tech-startups-rival-cluster-silicon-valley/"]]},
 {id:"apex",cut:"spillover",name:"Apex",what:"Satellite buses at production rate",type:"expand",score:76,base:"Playa Vista, Los Angeles",
  facts:["$200M Series D (Sept 2025), valued over $1B","Leased a new 55,000 SF building next to Factory One, taking it past 100,000 SF; move-in 2026","Expects the expansion to speed spacecraft production by 50%"],
  inf:["A company scaling this fast usually needs its next factory within 18–24 months","Westside supply is scarce and expensive"],
  need:"Factory Two, likely 100K+ SF",angle:"Offer a second-factory market scan before they start looking.",
  src:[["Apex","https://www.apexspace.com/blog/apex-raises-200-million-series-d-financing"]]},
 {id:"amca",cut:"spillover",name:"Advanced Manufacturing Company of America (Amca)",what:"Advanced manufacturing",type:"expand",score:72,base:"El Segundo",
  facts:["$300M Series B, late May 2026","Passed a $1B valuation about 18 months after founding"],
  inf:["Capital raised at this size usually turns into production floor within a year","Little public detail on their space plans: a discovery call, not a pitch"],
  need:"Production space; size unknown",angle:"Early relationship: market intel on where manufacturing space is still available.",
  src:[["California Gazette","https://cagazette.com/los-angeles-defense-tech-startups-rival-cluster-silicon-valley/"]]},
 {id:"sing",cut:"spillover",name:"Singularity Defense",what:"Missile interceptors",type:"expand",score:66,base:"El Segundo",
  facts:["$80M Series A, mid-July 2026, led by Khosla Ventures and Felicis; $400M valuation"],
  inf:["Series A hardware companies typically move from R&D space to a first production facility","Likely a smaller, secure first building"],
  need:"First production facility",angle:"Be their first broker. Small deal now, big relationship later.",
  src:[["California Gazette","https://cagazette.com/los-angeles-defense-tech-startups-rival-cluster-silicon-valley/"]]},
 {id:"mach",cut:"spillover",name:"Mach Industries",what:"Autonomous aircraft and drones built for mass production",type:"expand",score:58,base:"Huntington Beach (115,000 SF plant)",
  facts:["Raised $600M, announced Sept 10, 2026","Building a vertically integrated manufacturing system; bought rocket-motor maker Exquadrum for $50M in May"],
  inf:["Vertical integration means more specialized production space","Orange County base makes the Valley a stretch unless they want a second cluster"],
  need:"More production space; location open",angle:"Lower fit for Valley and Ventura; better for an Orange County broker.",
  src:[["SiliconANGLE","https://siliconangle.com/2026/09/10/defense-startup-mach-industries-raises-600m-amid-manufacturing-push/"]]},
 {id:"cast",cut:"spillover",name:"Castelion",what:"Low-cost hypersonic missiles",type:"watch",score:40,base:"El Segundo",
  facts:["Nearly $500M raised; $2.82B valuation","Breaking ground on a 1,000-acre, $220M campus in Sandoval County, New Mexico, with 300 jobs and 21 buildings planned"],
  inf:["Production that could not find California space at the right size and cost went out of state","The pitch to owners: Valley and Ventura buildings must be ready for this demand or lose it"],
  need:"Context, not a lead",angle:"Use it as the warning in landlord pitches: this is what happens when supply isn't ready.",
  src:[["New Mexico EDD","https://edd.newmexico.gov/pr/castelion-breaks-ground-on-project-ranger-in-rio-rancho-creating-300-high-paying-jobs/"],["California Gazette","https://cagazette.com/los-angeles-defense-tech-startups-rival-cluster-silicon-valley/"]]},
 {id:"asc",cut:"in-market",name:"ASC Process Systems",what:"Equipment used by Boeing and Lockheed Martin",type:"watch",score:35,base:"Valencia",
  facts:["Leased 80,317 SF at 28144 Witherspoon Pkwy, Valencia (Feb 2026); Colliers repped both sides","Santa Clarita Valley footprint now over 300,000 SF"],
  inf:["Proof that aerospace demand is already moving north from the South Bay","A comp to cite, not a prospect"],
  need:"Comp",angle:"Cite it in owner and tenant conversations as proof the demand is moving north.",
  src:[["CoStar","https://www.costar.com/article/2094940378/this-deal-shows-how-aerospace-demand-is-spilling-into-los-angeles-suburbs"]]}
];

const FIT=[
  ["Clear height for equipment (tenants say \"high clear heights\")",["ok","19'6\" in flex area"],["q","11' clear: light assembly only"]],
  ["More power than a typical warehouse",["q","Not listed: confirm amps/voltage"],["q","Not listed: confirm amps/voltage"]],
  ["Loading for equipment and parts",["ok","Two ground-level roll-up doors"],["ok","One roll-up door per suite"]],
  ["Higher parking ratio for engineers on site",["ok","Abundant free surface parking"],["ok","Abundant free surface parking"]],
  ["Security and entry control (defense tenants)",["q","Not listed: ask about fencing/access"],["q","Not listed: ask about fencing/access"]],
  ["Office plus production in one place",["ok","Office and flex, 15,080 SF"],["ok","39,189 SF contiguous office + flex"]]
];

const REVIEW = {
  reviewed: "Nov 29, 2026",
  snapshot: "Nov 2, 2026",
  updated: ["AeroVironment","PennyMac"],
  kept: "All other manufacturing leads and the Calabasas building-fit table."
};

const CUT_LABELS = {
  "in-market": "In Valley & Ventura",
  "spillover": "Spillover from the South Bay"
};
