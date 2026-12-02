// Scorecards for the courses on the trip: par, stroke index (handicap), yardage per tee, and each tee's
// course rating and slope. Live scoring and net scores read these.
// The one course here is a standard par-72 template so scoring works out of the box. Replace it (or add more)
// with your real courses from their official scorecards: copy the shape below. A course's id is what
// lib/cup.ts and saved rounds refer to, so keep ids short and don't change them once rounds are played.

export type Rating = { rating: number; slope: number };
export type Tee = { name: string; color: string; yards: number; men: Rating; women: Rating | null };
export type Hole = { n: number; par: number; hcpMen: number; hcpWomen: number; yards: Record<string, number> };
export type Course = { id: string; name: string; kind: string; par: number; tees: Tee[]; holes: Hole[] };

export const COURSES: Course[] = [
  {
    "id": "practice",
    "name": "Practice Course",
    "kind": "Par 72 template",
    "par": 72,
    "tees": [
      {
        "name": "Blue",
        "color": "#2f6fd6",
        "yards": 6670,
        "men": {
          "rating": 72.4,
          "slope": 131
        },
        "women": null
      },
      {
        "name": "White",
        "color": "#f2f5f8",
        "yards": 6201,
        "men": {
          "rating": 70.1,
          "slope": 125
        },
        "women": {
          "rating": 75.6,
          "slope": 131
        }
      },
      {
        "name": "Red",
        "color": "#d64545",
        "yards": 5332,
        "men": {
          "rating": 65.9,
          "slope": 113
        },
        "women": {
          "rating": 70.8,
          "slope": 121
        }
      }
    ],
    "holes": [
      {
        "n": 1,
        "par": 4,
        "hcpMen": 7,
        "hcpWomen": 5,
        "yards": {
          "Blue": 359,
          "White": 334,
          "Red": 287
        }
      },
      {
        "n": 2,
        "par": 4,
        "hcpMen": 3,
        "hcpWomen": 3,
        "yards": {
          "Blue": 390,
          "White": 363,
          "Red": 312
        }
      },
      {
        "n": 3,
        "par": 3,
        "hcpMen": 17,
        "hcpWomen": 17,
        "yards": {
          "Blue": 178,
          "White": 166,
          "Red": 143
        }
      },
      {
        "n": 4,
        "par": 5,
        "hcpMen": 1,
        "hcpWomen": 1,
        "yards": {
          "Blue": 499,
          "White": 464,
          "Red": 399
        }
      },
      {
        "n": 5,
        "par": 4,
        "hcpMen": 11,
        "hcpWomen": 11,
        "yards": {
          "Blue": 406,
          "White": 377,
          "Red": 324
        }
      },
      {
        "n": 6,
        "par": 4,
        "hcpMen": 5,
        "hcpWomen": 7,
        "yards": {
          "Blue": 359,
          "White": 334,
          "Red": 287
        }
      },
      {
        "n": 7,
        "par": 3,
        "hcpMen": 15,
        "hcpWomen": 15,
        "yards": {
          "Blue": 165,
          "White": 153,
          "Red": 132
        }
      },
      {
        "n": 8,
        "par": 4,
        "hcpMen": 9,
        "hcpWomen": 9,
        "yards": {
          "Blue": 421,
          "White": 392,
          "Red": 337
        }
      },
      {
        "n": 9,
        "par": 5,
        "hcpMen": 13,
        "hcpWomen": 13,
        "yards": {
          "Blue": 499,
          "White": 464,
          "Red": 399
        }
      },
      {
        "n": 10,
        "par": 4,
        "hcpMen": 8,
        "hcpWomen": 6,
        "yards": {
          "Blue": 406,
          "White": 377,
          "Red": 324
        }
      },
      {
        "n": 11,
        "par": 3,
        "hcpMen": 16,
        "hcpWomen": 16,
        "yards": {
          "Blue": 152,
          "White": 141,
          "Red": 121
        }
      },
      {
        "n": 12,
        "par": 4,
        "hcpMen": 4,
        "hcpWomen": 4,
        "yards": {
          "Blue": 390,
          "White": 363,
          "Red": 312
        }
      },
      {
        "n": 13,
        "par": 5,
        "hcpMen": 2,
        "hcpWomen": 2,
        "yards": {
          "Blue": 562,
          "White": 522,
          "Red": 449
        }
      },
      {
        "n": 14,
        "par": 4,
        "hcpMen": 12,
        "hcpWomen": 12,
        "yards": {
          "Blue": 374,
          "White": 348,
          "Red": 300
        }
      },
      {
        "n": 15,
        "par": 4,
        "hcpMen": 6,
        "hcpWomen": 8,
        "yards": {
          "Blue": 406,
          "White": 377,
          "Red": 324
        }
      },
      {
        "n": 16,
        "par": 3,
        "hcpMen": 18,
        "hcpWomen": 18,
        "yards": {
          "Blue": 152,
          "White": 141,
          "Red": 121
        }
      },
      {
        "n": 17,
        "par": 4,
        "hcpMen": 10,
        "hcpWomen": 10,
        "yards": {
          "Blue": 390,
          "White": 363,
          "Red": 312
        }
      },
      {
        "n": 18,
        "par": 5,
        "hcpMen": 14,
        "hcpWomen": 14,
        "yards": {
          "Blue": 562,
          "White": 522,
          "Red": 449
        }
      }
    ]
  }
];

export const ALL_COURSES: Course[] = COURSES;
export const courseById = (id: string) => ALL_COURSES.find((c) => c.id === id) ?? null;
