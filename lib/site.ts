// Everything that names this trip, in one place. Change these and the whole site follows:
// the header on every page, the browser tab, the link preview, the trophy and the organizer's name in the copy.
// These are the starting values: once the trip saves its own (trips.settings), the site uses those instead.
export const SITE = {
  name: "Our Golf Trip",            // what the trip is called, e.g. "The Desert Classic"
  cup: "The Cup",                   // the team trophy, e.g. "The Desert Classic Cup"
  place: "Your destination",        // where you're going, e.g. "Scottsdale, Arizona"
  year: "2027",                     // shown as "Est. 2027" in the footer
  organizer: "the organizer",       // first name used in the copy, e.g. "Alex" ("Send it to Alex")
  house: "the house",               // what everyone calls where you're staying, e.g. "the lake house"
  url: "http://localhost:3000",     // the live address, used for link previews
};

// The organizer's name at the start of a sentence ("The organizer will confirm it").
export const ORGANIZER = SITE.organizer.charAt(0).toUpperCase() + SITE.organizer.slice(1);
// Same for the house ("The house").
export const HOUSE = SITE.house.charAt(0).toUpperCase() + SITE.house.slice(1);
