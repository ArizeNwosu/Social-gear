/* Matt Heyn's for-lease listings, read from colliers.com (properties filtered to Matthew Heyn) on Dec 8, 2026.
   Public facts only. Sizes are the listed available range in square feet; rate is the asking rate exactly as
   listed (per SF), or null where the listing shows none. Same facts as lib/receptionists/colliers-heyn.js. */
const LISTINGS = [
  { name: "One Westlake", addr: "1 Baxter Way", city: "Westlake Village", area: "conejo", min: 7711, max: 46382, rate: null, kind: "Class A office", note: "Auditorium for 250, cafe, fitness center", id: "usa1125449" },
  { name: "Westlake Park Place", addr: "2945 Townsgate Rd", city: "Westlake Village", area: "conejo", min: 3196, max: 5595, rate: "$4.75", kind: "Office park", note: "Freeway frontage, balconies in select suites", id: "usa1175162" },
  { name: "2829 Townsgate Road", addr: "2829 Townsgate Rd", city: "Westlake Village", area: "conejo", min: 1027, max: 3505, rate: null, kind: "Class B office", note: "Free parking at 4 per 1,000", id: "usa1175161" },
  { name: "30301 Agoura Road", addr: "30301 Agoura Rd", city: "Agoura Hills", area: "conejo", min: 4000, max: 19249, rate: "$2.40 to $2.50", kind: "Class B office", note: "101 Tech Corridor, freeway-facing signage", id: "usa1175409" },
  { name: "The Commons Office", addr: "24025 Park Sorrento", city: "Calabasas", area: "conejo", min: 899, max: 29689, rate: null, kind: "Office campus", note: "Spec suites, tenant fitness center", id: "usa1125406" },
  { name: "4500 Park Granada", addr: "4500 Park Granada", city: "Calabasas", area: "conejo", min: null, max: null, rate: null, kind: "Class A office", note: "Size not shown on the listing", id: "usa1175180" },
  { name: "Corporate Pointe at West Hills", addr: "8521 Fallbrook Ave", city: "West Hills", area: "valley", min: 1402, max: 36050, rate: null, kind: "Office campus", note: "Parking at 5 per 1,000, auditoriums for 150", id: "usa1175159" },
  { name: "The Mix", addr: "8500 Balboa Blvd", city: "Northridge", area: "valley", min: 3794, max: 40000, rate: "$2.65 to $3.25", kind: "Office park", note: "Furnished conference center", id: "usa1175174" },
  { name: "Gateway Plaza", addr: "25360 Magic Mountain Pkwy", city: "Valencia", area: "valley", min: 1021, max: 17472, rate: null, kind: "Office", note: "Next to the I-5, no gross receipts tax", id: "usa1175164" },
  { name: "Sherman Plaza", addr: "15400 Sherman Way", city: "Van Nuys", area: "valley", min: 1153, max: 10865, rate: "$2.25", kind: "Class A office park", note: "Building and pylon signage", id: "usa1175154" },
  { name: "5990 Sepulveda Boulevard", addr: "5990 Sepulveda Blvd", city: "Sherman Oaks", area: "valley", min: 1477, max: 6528, rate: "$3.50", kind: "Class A office", note: "WiredScore Gold, cafe", id: "usa1175176" },
  { name: "12700 Ventura Boulevard", addr: "12700 Ventura Blvd", city: "Studio City", area: "valley", min: 56316, max: 56316, rate: null, kind: "Office, two full floors", note: "Divisible, private patios", id: "usa1150003" },
  { name: "NoHo 4640", addr: "4640 Lankershim Blvd", city: "North Hollywood", area: "valley", min: 1360, max: 7038, rate: null, kind: "Office", note: "Move-in ready spec suites", id: "usa1149989" },
  { name: "5200 Lankershim / 11135 Magnolia", addr: "5200 Lankershim Blvd", city: "North Hollywood", area: "valley", min: 1591, max: 40731, rate: null, kind: "Office", note: "Two blocks from the Metro", id: "usa1149988" },
  { name: "Studio Plaza", addr: "3400 W Riverside Dr", city: "Burbank", area: "valley", min: 2000, max: 43628, rate: null, kind: "Class A office", note: "Media District campus", id: "usa1140788" },
  { name: "Offices at Glendale Galleria", addr: "100 W Broadway", city: "Glendale", area: "valley", min: 1522, max: 13982, rate: null, kind: "Class A office", note: "No operating expense pass-throughs", id: "usa1140786" },
  { name: "EY Plaza", addr: "725 S Figueroa St", city: "Downtown LA", area: "downtown", min: 1125, max: 192059, rate: null, kind: "Class A high-rise", note: "LEED Platinum", id: "usa1125468" },
  { name: "707 Wilshire", addr: "707 Wilshire Blvd", city: "Downtown LA", area: "downtown", min: 19500, max: 19500, rate: null, kind: "Class A high-rise", note: "62 stories, helipad", id: "usa1136682" },
  { name: "601 Figueroa", addr: "601 Figueroa St", city: "Downtown LA", area: "downtown", min: 1334, max: 22886, rate: null, kind: "High-rise office", note: "WELL certified", id: "usa1175179" },
  { name: "California Market Center", addr: "110 E 9th St", city: "Downtown LA", area: "downtown", min: 4052, max: 64120, rate: null, kind: "Class A office", note: "Fashion District, creative office", id: "usa1175178" },
  { name: "Culver Connect", addr: "3000 S Robertson Blvd", city: "Los Angeles", area: "downtown", min: 3354, max: 28513, rate: null, kind: "Class A office", note: "Near the Expo Line", id: "usa1175404" }
];
const AREAS = { all: "All areas", conejo: "Conejo and Calabasas", valley: "Valley and Santa Clarita", downtown: "Downtown and West LA" };
