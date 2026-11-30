/* Zoning Radar items, reused from case-studies/zoning-radar.html.
   Reviewed Nov 29, 2026 (America/Los_Angeles). Status updates below are from
   official public records dated after the original Nov 5, 2026 snapshot.
   Items without a later official record are kept as they were, with that date.
*/
const ZONING_REVIEW = {
  reviewed: "Nov 29, 2026",
  snapshot: "Week of November 5, 2026",
  recordsWindow: "Sept 6 – Dec 5, 2026 (original scan window on the case-study page)"
};

const ZONING_ITEMS = [
  {
    id: "socsp",
    title: "South Oxnard Connect Specific Plan",
    where: "Oxnard · Saviers Rd corridor, Hueneme Rd to Van Ness Ave/Dollie St",
    status: "Commission recommended Nov 5 · Council hearing Dec 1, 2026",
    statusKind: "hot",
    chips: [["res","Residential"],["com","Mixed use"],["law","Rezoning"],["law","Housing element"],["law","Transit corridor"]],
    summary: "The City is proposing a specific plan for about 119 acres along the Gold Coast Transit Route 1 corridor. It raises development capacity on 13 designated opportunity sites and sets objective design standards. A voluntary tier program trades extra density for affordable units. The package includes a general plan and housing element amendment, a zoning map amendment and a Negative Declaration.",
    update: "On November 5, 2026, the Planning Commission recommended approval 5–0, with additional recommendations. The City Council public hearing is scheduled for December 1, 2026, after this page was prepared on November 29.",
    whyBroker: "Most of the corridor is existing strip retail. Once the plan passes, those owners can build housing or mixed use with objective standards, and many will not know it. The 13 opportunity sites remain the call list ahead of the December 1 Council hearing.",
    whyLandscape: "A 119-acre transit-oriented plan with 13 opportunity sites is a pipeline of new mixed-use and housing landscapes, plus upgrades to existing commercial frontage along Saviers Road.",
    facts: [
      ["Area", "~119 acres"],
      ["Case numbers", "PZ 26-620-01 · 26-570-01 · 26-640-01"],
      ["Filed by", "City of Oxnard, Long Range Planning"]
    ],
    sources: [
      ["Nov 5 Planning Commission agenda", "https://oxnardca.portal.civicclerk.com/event/6085/files/agenda/11739"],
      ["Oxnard Neighborhood Councils Weekly Packet, Nov 19, 2026 (Council hearing Dec 1)", "https://www.oxnard.gov/wp-content/uploads/Weekly-Packet.pdf"],
      ["City of Oxnard, South Oxnard Connect", "https://www.oxnard.gov/community-development/south-oxnard-connect"]
    ],
    tags: ["zoning","landscape"],
    updated: true
  },
  {
    id: "maulhardt",
    title: "Maulhardt-Stiles: up to 950 homes in East Village",
    where: "Oxnard · Cesar Chavez Dr, Gibraltar St, Camino Del Sol, N. Rose Ave",
    status: "Council acted Nov 17, 2026 · NOD posted Nov 19",
    statusKind: "done",
    chips: [["res","Residential"],["com","Commercial"],["law","General plan amendment"],["law","Zone change"],["law","Tentative map"],["law","EIR"]],
    summary: "A master-planned neighborhood on about 107 acres in the Northeast Community Specific Plan area. It allows up to 950 homes, up to 40,000 sq ft of commercial and 12.9 acres of parks. A tentative map creates master lots for phased development.",
    update: "Oxnard City Council acted on November 17, 2026. A Notice of Determination was received and posted on CEQAnet on November 19, 2026, listing the approval date as November 17. The plan still allows up to 950 homes, 40,000 sq ft of retail and general commercial, parks, circulation and landscaping.",
    whyBroker: "Master lots mean builder takedowns in phases, so land brokers and homebuilders should get in early. The 40,000 sq ft of commercial will need retail tenants. Nearby land just gained a large comparable.",
    whyLandscape: "The approved plan includes 12.9 acres of parks plus landscaping for up to 950 homes and 40,000 sq ft of commercial — a design/build and long-term maintenance opportunity once construction starts.",
    facts: [
      ["Scale", "950 units · 40,000 sq ft · 107 ac · 12.9 ac parks"],
      ["Parcels", "214-0-020-615 · -625 · -635"],
      ["Applicant", "Sanbell (Tanner Shelton) for the Maulhardt Stiles families"]
    ],
    sources: [
      ["CEQAnet Notice of Determination, posted Nov 19, 2026", "https://ceqanet.lci.ca.gov/2025020414/3"],
      ["Oxnard City Council agenda, Nov 17, 2026", "https://oxnardca.api.civicclerk.com/v1/Meetings/GetMeetingFileStream(fileId=11763,plainText=false)"],
      ["Oct 15 Planning Commission agenda", "https://oxnardca.portal.civicclerk.com/event/6065/files/agenda/11675"]
    ],
    tags: ["zoning","landscape"],
    updated: true
  },
  {
    id: "c1",
    title: "Neighborhood Commercial and Commercial Office zones removed",
    where: "County of Ventura · 30 parcels in Somis, Santa Susana, and the North Avenue Area Plan",
    status: "Board of Supervisors hearing Dec 15, 2026, 10:30 a.m.",
    statusKind: "hot",
    chips: [["com","Commercial"],["law","Rezoning"],["law","Zoning code rewrite"]],
    summary: "The County is amending its Non-Coastal Zoning Ordinance (case PL25-0013). The official hearing notice says the package removes the Commercial Office (CO) and Neighborhood Commercial (C1) zones and rezones the C1 parcels to Commercial Planned Development (CPD). The zone change applies to 30 parcels in the North Avenue Area Plan, Somis, and Santa Susana.",
    update: "The Board of Supervisors public hearing is on the Planning Division's tentative hearing schedule for December 15, 2026, at 10:30 a.m. That date is still ahead of this page's November 29 review. This update also tightens the original case-study wording of “every C1 parcel” to the 30 parcels named in the County's August 2026 hearing notice.",
    whyBroker: "Owners of those 30 parcels get a new zone, with different allowed uses and permit paths. It is a reason to call owners and tenants: your zoning is proposed to change, here is what it would mean.",
    whyLandscape: "A wider set of commercial uses on these parcels can change who occupies the sites and what landscape standard a new user will want, but this item is a zoning-code change, not a construction start.",
    facts: [
      ["Case", "PL25-0013"],
      ["Applies to", "30 parcels in Somis, Santa Susana, and the North Avenue Area Plan"],
      ["Next hearing", "Board of Supervisors, Dec 15, 2026, 10:30 a.m."]
    ],
    sources: [
      ["Ventura County Planning Commission notice of public hearing, PL25-0013", "https://rmadocs.venturacounty.gov/planning/hearings/planning-commission/planning-commission-notice-of-public-hearing-2026-08-17.pdf"],
      ["Planning Division tentative hearing schedule, effective Nov 2, 2026", "https://rmadocs.venturacounty.gov/planning/hearings/tentative-hearings-schedule/publications/current-planning-division-tentative-hearing-schedule.pdf"],
      ["Sept 17 Planning Commission agenda", "https://ventura.primegov.com/Portal/Meeting?meetingTemplateId=27916"]
    ],
    tags: ["zoning"],
    updated: true
  },
  {
    id: "amgen",
    title: "Amgen Building 50: 377,256 sq ft life-sciences building",
    where: "Thousand Oaks · 701 Pauling Dr (former Building 14)",
    status: "Approved · state notice Nov 2, 2026",
    statusKind: "done",
    chips: [["ind","R&D / life sciences"],["law","Specific plan amendment"],["law","Development permit"]],
    summary: "A new four-story technology and life-sciences building with a basement, loading dock and site work. It is paired with amendments to the Amgen Center Specific Plan (SP-16), including its height district map. The Planning Commission heard it September 14. The City filed its state Notice of Determination on November 2.",
    update: "No later official action was verified as of November 29, 2026. This item is kept from the November 5 snapshot, with the November 2 state notice as the last confirmed record.",
    whyBroker: "This is the largest commercial project in the Conejo this cycle. Expect demand for nearby housing, contractors and suppliers, and service retail. It is also a signal for life-science space across the 101 corridor.",
    whyLandscape: "A new 377,256 sq ft campus building with site work is a grounds, irrigation, and long-term maintenance opportunity at an existing Thousand Oaks campus.",
    facts: [
      ["Size", "377,256 sq ft · 4 stories"],
      ["Parcels", "526-0-210-135 · 526-0-210-145"],
      ["Cases", "DP 2026-70002 · SP 2026-70001"]
    ],
    sources: [
      ["CEQAnet", "https://ceqanet.lci.ca.gov/"],
      ["Thousand Oaks Planning Commission, Sept 14 agenda", "https://toaks.primegov.com/Portal/Meeting?meetingTemplateId=9624"]
    ],
    tags: ["zoning","landscape"],
    updated: false
  },
  {
    id: "moorpark",
    title: "Moorpark Downtown Specific Plan adopted",
    where: "Moorpark · downtown core",
    status: "Approved · state notice Oct 23, 2026",
    statusKind: "done",
    chips: [["res","Residential"],["com","Commercial"],["law","Rezoning"],["law","General plan amendment"]],
    summary: "Moorpark filed its Notice of Determination for the Downtown Specific Plan. The plan implements General Plan 2050 and includes a zoning code amendment, a general plan amendment and a zoning map amendment.",
    update: "No later official action was verified as of November 29, 2026. Kept from the November 5 snapshot. The original brief already noted that the state notice does not list which parcels gained capacity, so the city's land-use map still needs to be read before calling.",
    whyBroker: "Downtown parcels now sit under new rules. The state notice does not say which parcels gained capacity, so read the plan's land-use map before calling.",
    whyLandscape: "New downtown rules can unlock redevelopment and streetscape work; the specific parcels still have to be read from the city's plan map, which this brief does not invent.",
    facts: [
      ["State file", "SCH 2022050327"]
    ],
    sources: [
      ["CEQAnet NOD", "https://ceqanet.lci.ca.gov/2022050327/5"]
    ],
    tags: ["zoning","landscape"],
    updated: false
  }
];

const ZONING_ALSO = [
  {project:"Cedar Apartments",city:"Ventura",what:"96 units (15 affordable), 4.86 ac, R-3-2",status:"Approved, notice Nov 3",contact:"Vacant site; get APN from city file",href:"https://ceqanet.lci.ca.gov/2026110091",updated:false},
  {project:"Thompson Court Apartments",city:"Ventura",what:"75 units, 3½ stories, 8 very-low-income",status:"Notice Sept 16",contact:"073-0-212-190, -200, -270",href:"https://ceqanet.lci.ca.gov/2026090683",updated:false},
  {project:"Two Eleven Condominium Map",city:"Ventura",what:"Merges 3 lots into a condo subdivision for an entitled project",status:"Notice Sept 24",contact:"073-0-121-130, -140, -150",href:"https://ceqanet.lci.ca.gov/2026091094",updated:false},
  {project:"Roussey parcel map",city:"Oxnard",what:"Splits 4.19 ac into 4 parcels",status:"Heard Oct 15 · Council next",contact:"205-0-443-085 · 3451–3501 Saviers Rd · Roussey Family Partnership",href:"https://oxnardca.portal.civicclerk.com/event/6065/files/agenda/11675",updated:false},
  {project:"RiverPark Specific Plan amendment",city:"Oxnard",what:"City land in District E moves from Public Facilities to Commercial: Regional",status:"City Council, Oct 20",contact:"132-0-033-010 · 132-0-311-065, -075",href:"",updated:false}
];
