/**
 * Guesses what kind of thing a wish is (self-care, clothes, tech…) from its words and its shop's address,
 * with a small hand-drawn icon for each kind. Used for wishes without a photo.
 */

export type Category = {
  id: string;
  label: string;
  /**
   * Lower-case words to look for. Each matches at the start of a word ("sneaker" finds "sneakers");
   * one ending in a space must be the whole word, plural allowed ("hat " finds "hats" but not "that").
   */
  words: string[];
  icon: string[];
};

/** A circle as a path (the pen tool handles curves better than arcs). */
function circle(cx: number, cy: number, rx: number, ry = rx) {
  const k = 0.5523;
  return `M${cx + rx} ${cy} C${cx + rx} ${cy + ry * k} ${cx + rx * k} ${cy + ry} ${cx} ${cy + ry} C${cx - rx * k} ${cy + ry} ${cx - rx} ${cy + ry * k} ${cx - rx} ${cy} C${cx - rx} ${cy - ry * k} ${cx - rx * k} ${cy - ry} ${cx} ${cy - ry} C${cx + rx * k} ${cy - ry} ${cx + rx} ${cy - ry * k} ${cx + rx} ${cy} Z`;
}

// Checked in order, so the more specific groups come first.
const CATEGORIES: Category[] = [
  {
    id: "pets",
    label: "For a pet",
    words: ["dog", "puppy", "cat ", "kitten", "pet ", "leash", "collar", "chewy", "barkbox", "litter", "fish food"],
    icon: [
      "M8.6 16.6 C8.6 14.2 10.1 12.6 12 12.6 C13.9 12.6 15.4 14.2 15.4 16.6 C15.4 18.6 13.9 19.6 12 19.1 C10.1 19.6 8.6 18.6 8.6 16.6 Z",
      circle(6.6, 11.2, 1.5, 1.9),
      circle(9.8, 7.6, 1.5, 1.9),
      circle(14.2, 7.6, 1.5, 1.9),
      circle(17.4, 11.2, 1.5, 1.9),
    ],
  },
  {
    id: "giftcard",
    label: "Gift card or tickets",
    words: ["gift card", "giftcard", "voucher", "ticket", "concert", "class ", "lesson", "experience", "membership", "subscription", "spa day", "massage"],
    icon: [
      "M4 7.5 L20 7.5 L20 10.5 C18.8 10.5 18 11.2 18 12 C18 12.8 18.8 13.5 20 13.5 L20 16.5 L4 16.5 L4 13.5 C5.2 13.5 6 12.8 6 12 C6 11.2 5.2 10.5 4 10.5 Z",
      "M14.5 8.2 L14.5 9.6 M14.5 11.3 L14.5 12.7 M14.5 14.4 L14.5 15.8",
    ],
  },
  {
    id: "selfcare",
    label: "Self-care",
    words: [
      "perfume", "fragrance", "cologne", "eau de", "lipstick", "lip ", "lip balm", "gloss", "makeup", "mascara", "blush", "eyeshadow",
      "foundation", "concealer", "skincare", "skin care", "serum", "moistur", "lotion", "cream", "cleanser", "sunscreen", "spf", "mask",
      "bath", "bubble", "body wash", "soap", "shampoo", "conditioner", "hair", "nail", "nail polish", "spa ", "candle", "self care", "self-care",
      "sephora", "ulta", "glossier", "aesop", "lush", "the ordinary", "rare beauty", "fenty", "le labo", "byredo",
    ],
    icon: ["M12 19.4 C7.2 15.6 4.2 12.8 4.2 9.5 C4.2 7.1 6 5.3 8.2 5.3 C9.8 5.3 11.1 6.2 12 7.7 C12.9 6.2 14.2 5.3 15.8 5.3 C18 5.3 19.8 7.1 19.8 9.5 C19.8 12.8 16.8 15.6 12 19.4 Z"],
  },
  {
    id: "jewelry",
    label: "Jewellery",
    words: [
      "necklace", "ring", "earring", "bracelet", "jewel", "pendant", "chain", "watch", "anklet",
      "hoop", "stud ", "bangle", "cuff ", "cufflink", "choker", "locket", "brooch", "charm ", "piercing",
      "gemstone", "birthstone",
      "mejuri", "pandora", "tiffany", "swarovski", "missoma", "monica vinader", "david yurman", "kendra scott",
      "gorjana", "catbird", "cartier", "astrid", "ana luisa", "brilliant earth", "vrai",
    ],
    icon: ["M7 5 L17 5 L20.4 9.5 L12 19.8 L3.6 9.5 Z", "M3.6 9.5 L20.4 9.5", "M9.6 5 L8.4 9.5 L12 19.8 L15.6 9.5 L14.4 5"],
  },
  {
    id: "bags",
    label: "Bags and accessories",
    words: ["bag", "tote", "purse", "wallet", "backpack", "clutch", "crossbody", "card holder", "keychain", "sunglasses"],
    icon: ["M5 9 L19 9 L18 19.8 L6 19.8 Z", "M9 9 C9 5.6 10.2 4.2 12 4.2 C13.8 4.2 15 5.6 15 9"],
  },
  {
    id: "shoes",
    label: "Shoes",
    words: ["shoe", "sneaker", "trainer", "boot", "slipper", "sandal", "loafer", "heels", "nike", "adidas", "new balance", "converse", "vans", "ugg", "birkenstock", "allbirds", "asics", "hoka"],
    icon: [
      "M3.6 16.6 L3.9 9.4 C5.6 9.8 7 10 8.2 9.3 L13 12.9 C16 13.5 19 13.9 20.2 15.3 C20.7 16 20.5 17 20 17.5 L4.2 17.5 Z",
      "M9.7 10.6 L8.5 12",
      "M11.4 11.8 L10.3 13.2",
    ],
  },
  {
    id: "clothes",
    label: "Clothes",
    words: [
      "sock", "shirt", "tee ", "t-shirt", "sweater", "jumper", "cardigan", "hoodie", "sweatshirt", "jacket", "coat", "vest", "pants", "jeans",
      "trousers", "leggings", "shorts", "skirt", "dress", "scarf", "hat ", "beanie", "cap ", "gloves", "mittens", "pajama", "pyjama", "robe",
      "underwear", "fleece", "knit", "uniqlo", "bombas", "aritzia", "zara", "h&m", "lululemon", "patagonia", "everlane", "gap.com",
      "madewell", "abercrombie", "levi", "north face", "arcteryx", "cos.com", "muji",
    ],
    icon: ["M8.5 4.6 L4 7 L5.6 10.4 L7.6 9.6 L7.6 19.5 L16.4 19.5 L16.4 9.6 L18.4 10.4 L20 7 L15.5 4.6 C14.8 6 13.6 6.8 12 6.8 C10.4 6.8 9.2 6 8.5 4.6 Z"],
  },
  {
    id: "tech",
    label: "Tech",
    words: [
      "headphone", "earbud", "airpod", "speaker", "phone", "iphone", "phone case", "charger", "cable", "keyboard", "mouse", "monitor", "laptop",
      "ipad", "tablet", "kindle", "camera", "polaroid", "instax", "lens", "drone", "smart", "watch band", "apple.com", "bestbuy", "sony",
      "bose", "anker", "logitech", "samsung", "gopro", "tech",
    ],
    icon: [
      "M5 15 L5 12.2 C5 8 8 5 12 5 C16 5 19 8 19 12.2 L19 15",
      "M4.2 14.2 C5.5 13.8 6.7 13.8 7.6 14.2 L7.6 19.4 C6.6 19.8 5.3 19.8 4.2 19.4 Z",
      "M19.8 14.2 C18.5 13.8 17.3 13.8 16.4 14.2 L16.4 19.4 C17.4 19.8 18.7 19.8 19.8 19.4 Z",
    ],
  },
  {
    id: "games",
    label: "Games and toys",
    words: ["game", "lego", "puzzle", "toy", "plush", "stuffed", "nintendo", "switch", "playstation", "xbox", "controller", "card game", "board game", "squishmallow", "jellycat"],
    icon: [
      "M7.6 8.6 L16.4 8.6 C18.9 8.6 20.4 11.1 20.7 14.5 C20.9 17 18.9 18 17.5 16.8 L15.8 15 L8.2 15 L6.5 16.8 C5.1 18 3.1 17 3.3 14.5 C3.6 11.1 5.1 8.6 7.6 8.6 Z",
      "M8 10.6 L8 13.2 M6.7 11.9 L9.3 11.9",
      circle(15.6, 11.2, 0.6),
      circle(17.3, 12.8, 0.6),
    ],
  },
  {
    id: "books",
    label: "Books",
    words: ["book", "novel", "paperback", "hardcover", "cookbook", "comic", "manga", "poetry", "bookshop", "barnes", "audible"],
    icon: ["M4.5 5.6 C7 5 9.6 5.4 12 7 C14.4 5.4 17 5 19.5 5.6 L19.5 18.4 C17 17.9 14.4 18.3 12 19.9 C9.6 18.3 7 17.9 4.5 18.4 Z", "M12 7 L12 19.9"],
  },
  {
    id: "art",
    label: "Art and stationery",
    words: ["pen ", "pencil", "marker", "notebook", "journal", "planner", "sketch", "paint", "brush", "canvas", "sticker", "stationery", "washi", "crayon", "art supplies", "craft", "yarn", "embroider"],
    icon: ["M15.2 4.6 L19.4 8.8 L9 19.2 L4.2 19.8 L4.8 15 Z", "M13 6.8 L17.2 11", "M4.9 15.1 L8.9 19.1"],
  },
  {
    id: "music",
    label: "Music",
    words: ["vinyl", "record", "album", "guitar", "ukulele", "piano", "music", "spotify", "turntable", "keyboard piano"],
    icon: [
      "M9 17.4 L9 6 L18 4.5 L18 15.6",
      "M9 8.8 L18 7.3",
      circle(7, 17.6, 2.1, 1.7),
      circle(16, 15.8, 2.1, 1.7),
    ],
  },
  {
    id: "plants",
    label: "Plants and flowers",
    words: ["plant", "succulent", "cactus", "flower", "bouquet", "seed", "garden", "bonsai", "orchid", "terrarium"],
    icon: [
      "M7.5 13.5 L16.5 13.5 L15.5 20 L8.5 20 Z",
      "M12 13.5 L12 8.4",
      "M12 9.6 C9.5 9.6 7.6 8 7.2 5.4 C9.8 5.2 11.8 6.8 12 9.6",
      "M12 8.6 C12.4 5.8 14.4 4.2 17 4.4 C16.8 7 14.6 8.6 12 8.6",
    ],
  },
  {
    id: "sport",
    label: "Sport and outdoors",
    words: ["yoga", "gym", "workout", "dumbbell", "weights", "ball ", "bike", "cycling", "hiking", "camping", "tent", "running", "tennis", "golf", "ski ", "snowboard", "climbing", "fitness", "rei.com"],
    icon: [circle(12, 12, 8), "M5.6 7.4 C9.2 9.4 10.2 14 8.8 19.1", "M18.4 7.4 C14.8 9.4 13.8 14 15.2 19.1"],
  },
  {
    id: "drinks",
    label: "Coffee, tea and drinks",
    words: ["coffee", "tea ", "matcha", "espresso", "mug", "cup ", "tumbler", "stanley", "bottle", "wine", "whisky", "whiskey", "beer", "sake", "kettle", "french press"],
    icon: [
      "M5 8.2 L15 8.2 L14.4 18 C14.3 19 13.6 19.5 12.8 19.5 L7.2 19.5 C6.4 19.5 5.7 19 5.6 18 Z",
      "M15 10.2 C17.5 10.2 18.6 11.3 18.4 12.9 C18.2 14.4 16.8 15.2 14.7 15",
      "M8.6 3.8 C7.9 4.8 9.3 5.4 8.6 6.4",
      "M11.6 3.8 C10.9 4.8 12.3 5.4 11.6 6.4",
    ],
  },
  {
    id: "treats",
    label: "Treats",
    words: ["chocolate", "candy", "sweets", "cookie", "snack", "treat", "cake", "baked", "jam", "honey", "sauce", "hot sauce", "food", "gourmet", "trader joe"],
    icon: [
      "M6.2 11.4 L7.8 19.4 L16.2 19.4 L17.8 11.4 Z",
      "M5.6 11.4 C5.1 8.4 7.6 6.6 9.6 7.4 C10.3 5.2 13.7 5.2 14.4 7.4 C16.4 6.6 18.9 8.4 18.4 11.4",
      "M10 11.8 L10.6 19 M14 11.8 L13.4 19",
    ],
  },
  {
    id: "home",
    label: "Home",
    words: ["blanket", "throw", "pillow", "cushion", "lamp", "vase", "rug ", "sheets", "towel", "diffuser", "frame", "poster", "art print", "kitchen", "pan ", "pot ", "knife", "home", "decor", "ikea", "west elm", "crate", "target.com"],
    icon: ["M4.4 11.2 L12 4.6 L19.6 11.2", "M6.6 9.6 L6.6 19.5 L17.4 19.5 L17.4 9.6", "M10.4 19.5 L10.4 14.6 L13.6 14.6 L13.6 19.5"],
  },
];

const GIFT: Category = {
  id: "gift",
  label: "A gift",
  words: [],
  icon: [
    "M4.5 9 L19.5 9 L19.5 12 L4.5 12 Z",
    "M5.6 12 L5.6 19.5 L18.4 19.5 L18.4 12",
    "M12 9 L12 19.5",
    "M12 9 C10 9 7.5 8.5 7.8 6.6 C8.2 4.8 10.6 5.6 12 9 C13.4 5.6 15.8 4.8 16.2 6.6 C16.5 8.5 14 9 12 9",
  ],
};

/** Best guess at what kind of thing a wish is, from its words and its shop's address. */
export function guessCategory(title: string, link?: string): Category {
  let shop = "";
  if (link) {
    try {
      const u = new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`);
      shop = `${u.hostname.replace(/^www\./, "")} ${decodeURIComponent(u.pathname).replace(/[-_/+.]/g, " ")}`;
    } catch {
      shop = link;
    }
  }
  const text = ` ${title} ${shop} `.toLowerCase().replace(/\s+/g, " ");
  return CATEGORIES.find((c) => c.words.some((w) => pattern(w).test(text))) ?? GIFT;
}

const patterns = new Map<string, RegExp>();
function pattern(word: string) {
  let re = patterns.get(word);
  if (!re) {
    const core = word.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    re = new RegExp(`(^|[^a-z0-9])${core}${word.endsWith(" ") ? "(e?s)?(?![a-z0-9])" : ""}`);
    patterns.set(word, re);
  }
  return re;
}
