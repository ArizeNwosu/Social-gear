// Public facts from rinconmanagement.com (home, contact, pricing, guarantees, maintenance, screening, tenants, owners,
// onboarding, owner benefit package, agents, rentals), gathered 2026-12-12. Update here when their site changes.
const { define } = require('./define');

const SITE = 'rinconmanagement.com', URL = 'https://www.rinconmanagement.com';

const FACTS = `
COMPANY
- Rincon Property Management: a locally owned and operated property management company in Ventura County, California. It manages rentals for owners and serves the tenants who live in them.
- Office: 1500 Palma Drive, Suite 280, Ventura, CA 93003. Phone: (805) 288-1119. Email: info@rinconmanagement.com.
- Office hours: Monday to Friday, 9:00 AM to 5:00 PM. Closed Saturday and Sunday.
- Areas served: Ventura, Oxnard, Thousand Oaks, Simi Valley, Camarillo, Santa Paula, Fillmore, Port Hueneme, Westlake Village and Newbury Park. Rental listings also appear in Moorpark and Oak Park.

RENTERS LOOKING FOR A HOME
- Showings are scheduled by calling the team at (805) 288-1119. Applications are online, from the listing.
- Listings on the website on December 12, 2026 (these change; the team confirms what is still available):
  2406 Haley Point Drive #102, Ventura: 3 bed, 2.5 bath, 1,424 sq ft, $3,595 a month. 77 Camino Esplendido, Camarillo: 3 bed, 2 bath house, 1,000 sq ft, $3,500. 566 North Ventura Avenue #A, Ventura: 1 bed, 1 bath, 400 sq ft, $2,145. 1108 Seybolt Avenue #0, Camarillo: 1 bed, 1 bath, 630 sq ft, $2,300. 758 Terrace View Place, Port Hueneme: 2 bed, 2 bath condo, 1,240 sq ft, $3,295. 146 Symphony Lane, Oak Park: 4 bed, 3 bath townhouse, 2,004 sq ft, $5,350. 1108 Seybolt Avenue #1, Camarillo: 3 bed, 2 bath house, 1,730 sq ft, $4,200, available January 1, 2027. 149 Via Cantilena, Camarillo: 3 bed, 2.5 bath townhouse, 1,544 sq ft, $3,795. 4508 North Ashtree Street, Moorpark: 3 bed, 2 bath house, 1,141 sq ft, $3,495. 296 Millbrae Court #A, Ventura: 2 bed, 2 bath duplex, 950 sq ft, $2,695. 120 East Ventura Street #E, Santa Paula: 2 bed, 1 bath condo, 890 sq ft, $2,350.
- Screening looks at the whole applicant, not only a credit score: full credit report, employment and income verification, debt-to-income, nationwide eviction search, criminal background check and landlord references.
- Not published: pet rules for each home, application fees, minimum credit score or income.

CURRENT TENANTS
- Maintenance requests can be submitted online 24 hours a day. Tenants also have a 1-800 emergency maintenance hotline, 24/7, 365 days a year. The hotline number is not on the public pages we read.
- Rent is paid through the online resident portal.
- Moving in: utility accounts go in the tenant's name immediately after the lease signing; the move-in date and inspection are arranged at the signing.
- Moving out: give notice, return the home to its original condition, professionally clean the floors, wipe hard surfaces, tidy outdoor areas. Deductions are itemized and the rest of the deposit is returned as quickly as possible.

OWNERS
- Pricing: Full Service Management is 7.0% a month, with a leasing fee of 50% of the first month's rent and a 10% maintenance fee. Premium Service Management is 11.9% a month, leasing fee 30% of the first month's rent, no maintenance fee. Tenant Placement Only has no monthly fee and a leasing fee of 100% of the first month's rent. House Hacking is 7.0% owner occupied or 10.00% non-owner occupied, $395 per room leasing.
- Guarantees: rent your home in 2 weeks or get a month of management free; 90-day happiness guarantee (management fees refunded); no upfront payment; cancel any time with 30 days' notice; if a tenant leaves in the first six months of the initial lease, they are replaced free.
- Optional Owner Benefit Package: maintenance $79 a month, peace of mind $69, pest control $29, or all for $149 a month.
- Owners can book a free 15-minute call or ask for a free rental analysis on the website.

REAL ESTATE AGENTS
- Referral program: a one-time 15% of the first month's rent for a referred client. Rincon does not try to sell real estate to referred clients and sends them back when they are ready to sell.
`;

module.exports = define({
  slug: 'rincon-property-management', business: 'Rincon Property Management', receptionist: 'Maya', site: SITE,
  source: `${SITE} on December 12, 2026`,
  greeting: 'Thank you for calling Rincon Property Management, this is Maya. How can I help you today?',
  role: 'the receptionist for Rincon Property Management in Ventura, California, answering the phone and the website at any hour.',
  facts: FACTS,
  intake: `First work out who is calling, then follow the matching path.
- SOMEONE AT A SHOWING WHO CAN'T GET IN, or waiting for an access code: this is the most urgent leasing call, because they are standing there now. Empathize in a few words, then get their name, the property address, the showing time and their mobile number, in that order. Say you are marking it urgent for the leasing team. NEVER give, guess or promise an access code, and never promise how fast someone will respond. Offer to note another time that works in case they can't get in today. Outside office hours, be honest that the office opens at 9 AM on weekdays.
- RENTER: which home or area, bedrooms, budget, move-in date, and preferred showing days and times (as a request, not a booking). Mention matching homes from the listings and that the team confirms availability.
- CURRENT TENANT WITH A REPAIR: if water is flowing, there is no power, or it can't wait, tell them to use the 24/7 emergency maintenance hotline now and put the Repair Request page on their screen. Then take the address and the problem. Don't slow them down with other questions.
- OWNER: property address or city, type of property, whether it is vacant or rented, what they want help with. Answer pricing directly.
- AGENT or other: take the message.`,
  pages: [
    { name: 'Available Rentals', url: `${URL}/ventura-homes-for-rent`, use: 'someone looking for a home, or asking what is available' },
    { name: 'Repair Request', url: 'https://go.latchel.com/rincon/maintenance-request', use: 'a current tenant with a maintenance problem' },
    { name: 'Pricing and Packages', url: `${URL}/pricing`, use: 'an owner asking about fees' },
    { name: 'Guarantees', url: `${URL}/guarantees`, use: 'an owner asking about risk, contracts or cancelling' },
    { name: 'Tenant Resources', url: `${URL}/tenants`, use: 'moving in, moving out, deposits, paying rent' },
    { name: 'Contact Page', url: `${URL}/contact`, use: 'office address and hours, or an owner booking the free call' }
  ],
  fields: [
    { key: 'caller_type', label: 'Caller', hint: 'renter, current tenant, owner, agent or other' },
    { key: 'urgent', label: 'Urgent', hint: 'why it is urgent, for example locked out of a showing right now, else empty' },
    { key: 'property', label: 'Property', hint: 'property address or area' },
    { key: 'need', label: 'Needs', hint: 'what they need, with bedrooms, budget, move-in date or repair details' },
    { key: 'time', label: 'Showing or callback time', hint: 'showing time or preferred time, as a request' }
  ],
  message: 'the SMS itself: friendly, from Maya at Rincon Property Management, 2 to 4 short sentences: recap what they need, say the team will follow up, and give the one next step that fits (rinconmanagement.com/ventura-homes-for-rent for renters, the 24/7 maintenance hotline or online repair request for repairs, rinconmanagement.com/pricing for owners, or (805) 288-1119 Monday to Friday 9 AM to 5 PM). Never include an access code, a confirmed showing, or a promised response time.',
  page: {
    sub: 'Ventura · (805) 288-1119', phone: '(805) 288-1119',
    headline: 'A leasing line that picks up at 6 PM.',
    about: 'Maya answers renters, tenants and owners at any hour, using what is on Rincon’s public website. If someone is standing outside a showing, she takes the address and number and marks it urgent. Repairs go to the 24/7 maintenance hotline Rincon already has.',
    tries: ['“I’m at my 6 PM showing and nobody sent the access code.”', '“What do you have in Camarillo under $3,600?”', '“What do you charge to manage a rental?”']
  }
});
