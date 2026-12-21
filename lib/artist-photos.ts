// Artist photo library (docs/artist-photos): a photo of the artist, used as a workshop's card image when the workshop has
// no poster and its artist record has no photo either (the daily imports only set choreographer_name, so their rows
// often have no artist record). Files are public/artist-photos/<slug>.jpg; sources and licence notes are in
// docs/artist-photos/artists.json, which a unit test keeps in step with this list.

/** Slug of each photo, with the artist names it stands for (exact names; matching ignores case and extra spaces). */
export const ARTIST_PHOTO_NAMES: Record<string, string[]> = {
  "abhi-badarshahi": ["Abhi Badarshahi"],
  "abhishek-vernekar": ["Abhishek Vernekar"],
  "adib": ["Adib", "Adib Khan"],
  "alexander-noel": ["Alexander Noel", "Noel Alexander"],
  "ankit-and-riya": ["Ankit & Riya", "Ankit + Riya", "Ankit and Riya", "Ankit x Riya"],
  "anvi-shetty": ["Anvi Shetty"],
  "ashish-lama": ["Ashish Lama"],
  "bhaskar": ["Bhaskar", "Bhaskar Suresh"],
  "cherry": ["Cherry"],
  "enette-dsouza": ["Enette D'Souza", "Enette Dsouza", "Enette DSouza"],
  "harsh-bhagchandani": ["Harsh Bhagchandani"],
  "harsh-kumar": ["Harsh Kumar"],
  "jordan-yashazvi": ["Jordan Yashazvi"],
  "junaid-sharif": ["Junaid Sharif"],
  "komal-mawani": ["Komal Mawani"],
  "kunal-pal": ["Kunal Pal"],
  "leonel-sequeira": ["Leonel Sequeira", "Leonel Sequeria"],
  "noel": ["Noel"],
  "om-tarphe": ["Om Tarphe"],
  "omkar-dhomase": ["Omkar Dhomase"],
  "pranay-theerdhala": ["Pranay Theerdhala"],
  "prateek-shettigar": ["Prateek Shettigar"],
  "rudra-barve": ["Rudra Barve"],
  "sagar-chand": ["Sagar Chand"],
  "sahil": ["Sahil"],
  "sanchali": ["Sanchali"],
  "sanket-panchal": ["Sanket Panchal"],
  "sayture": ["Sayture"],
  "shazeb-sheikh": ["Shazeb Sheikh"],
  "shreyas-amin": ["Shreyas Amin"],
  "simran-jat": ["Simran Jat", "Simran Jatt"],
  "sonali-bhadauria": ["Sonali Bhadauria"],
  "trishala": ["Trishala"],
  "varsha-rajesh": ["Varsha Rajesh"],
  "vikas-paudel": ["Vikas Paudel"],
  "vipul-devrani": ["Vipul Devrani"],
};

/** How an artist's name is matched: trimmed, single spaces, lower case (also the artist_photos table's key, 0043). */
export const nameKey = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();
const key = nameKey;
const BY_NAME = new Map(Object.entries(ARTIST_PHOTO_NAMES).flatMap(([slug, names]) => names.map((n) => [key(n), slug] as const)));

/** The library photo for an artist name, as a full https:// URL, or null. */
export function libraryPhoto(name: string | null | undefined): string | null {
  const slug = name ? BY_NAME.get(key(name)) : undefined;
  return slug ? `https://www.getcued.in/artist-photos/${slug}.jpg` : null;
}
