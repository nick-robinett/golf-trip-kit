// The lodging card on the Lodging tab: an example of the kind of place you're after, shown until the
// organizer marks the house booked on the Trip desk (then the real details take over).
// Edit freely. Photos are optional: drop images in public/lodging/ and list them here.
export const EXAMPLE_LODGING = {
  tag: "Example",
  name: "A big house for the group",
  where: "Near the courses · Airbnb or VRBO",
  photos: [] as { src: string; alt: string }[],
  stats: [["5", "bedrooms"], ["4", "baths"], ["12", "sleeps"]] as [string, string][],
  rows: [
    ["Beds", "A bed for everyone, plus couches"],
    ["Golf", "Courses a short drive away"],
    ["Hang out", "Big kitchen, a deck, room to spread out"],
  ] as [string, string][],
  link: { href: "https://www.airbnb.com/", label: "Browse rentals" },
};
