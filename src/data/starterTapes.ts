export interface StarterTrack {
  title: string;
  artist: string;
  youtubeUrl: string;
  youtubeId: string;
  durationSeconds: number;
  thumbnailUrl: string;
}

export type TapeMood = 'Romantic' | 'Sad' | 'Party' | 'Study' | 'English';

export interface StarterTape {
  id: string;
  catalogNumber: string;
  title: string;
  mood: TapeMood;
  category: TapeMood;
  subtitle: string;
  totalDurationLabel: string;
  coverImage: string;
  coverAspect: '16:9' | '4:3';
  tracks: StarterTrack[];
}

export const STARTER_TAPES: StarterTape[] = [
  {
    "id": "ishq-and-late-nights",
    "catalogNumber": "NO. 01",
    "title": "Ishq & Late Nights",
    "mood": "Romantic",
    "category": "Romantic",
    "subtitle": "Arijit Singh, Mohit Chauhan, Atif Aslam, Pritam & Shreya Ghoshal",
    "totalDurationLabel": "60m  12 tracks (from 24 vault)",
    "coverImage": "https://i.ytimg.com/vi/vKDsAB1ccn0/maxresdefault.jpg",
    "coverAspect": "16:9",
    "tracks": [
      {
        "title": "Qaafirana",
        "artist": "Arijit Singh & Nikhita Gandhi",
        "youtubeUrl": "https://www.youtube.com/watch?v=0wDvr7vipbI",
        "youtubeId": "0wDvr7vipbI",
        "durationSeconds": 342,
        "thumbnailUrl": "https://i.ytimg.com/vi/0wDvr7vipbI/hqdefault.jpg"
      },
      {
        "title": "Aayat",
        "artist": "Arijit Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=vKDsAB1ccn0",
        "youtubeId": "vKDsAB1ccn0",
        "durationSeconds": 248,
        "thumbnailUrl": "https://i.ytimg.com/vi/vKDsAB1ccn0/hqdefault.jpg"
      },
      {
        "title": "Phir Le Aya Dil",
        "artist": "Arijit Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=k6BnSIs3XUQ",
        "youtubeId": "k6BnSIs3XUQ",
        "durationSeconds": 140,
        "thumbnailUrl": "https://i.ytimg.com/vi/k6BnSIs3XUQ/hqdefault.jpg"
      },
      {
        "title": "Tum Se Hi",
        "artist": "Mohit Chauhan",
        "youtubeUrl": "https://www.youtube.com/watch?v=Cb6wuzOurPc",
        "youtubeId": "Cb6wuzOurPc",
        "durationSeconds": 339,
        "thumbnailUrl": "https://i.ytimg.com/vi/Cb6wuzOurPc/hqdefault.jpg"
      },
      {
        "title": "O Rangrez",
        "artist": "Shreya Ghoshal & Javed Bashir",
        "youtubeUrl": "https://www.youtube.com/watch?v=jmpUP1MaQ9Q",
        "youtubeId": "jmpUP1MaQ9Q",
        "durationSeconds": 385,
        "thumbnailUrl": "https://i.ytimg.com/vi/jmpUP1MaQ9Q/hqdefault.jpg"
      },
      {
        "title": "Moh Moh Ke Dhaage",
        "artist": "Papon",
        "youtubeUrl": "https://www.youtube.com/watch?v=T-8vVY-IECk",
        "youtubeId": "T-8vVY-IECk",
        "durationSeconds": 323,
        "thumbnailUrl": "https://i.ytimg.com/vi/T-8vVY-IECk/hqdefault.jpg"
      },
      {
        "title": "Tere Bina",
        "artist": "A.R. Rahman & Chinmayi",
        "youtubeUrl": "https://www.youtube.com/watch?v=9JDSGhhiOwI",
        "youtubeId": "9JDSGhhiOwI",
        "durationSeconds": 289,
        "thumbnailUrl": "https://i.ytimg.com/vi/9JDSGhhiOwI/hqdefault.jpg"
      },
      {
        "title": "Tu Jaane Na",
        "artist": "Atif Aslam",
        "youtubeUrl": "https://www.youtube.com/watch?v=P8PWN1OmZOA",
        "youtubeId": "P8PWN1OmZOA",
        "durationSeconds": 338,
        "thumbnailUrl": "https://i.ytimg.com/vi/P8PWN1OmZOA/hqdefault.jpg"
      },
      {
        "title": "Saibo",
        "artist": "Shreya Ghoshal & Tochi Raina",
        "youtubeUrl": "https://www.youtube.com/watch?v=yZ2pzeQpdMg",
        "youtubeId": "yZ2pzeQpdMg",
        "durationSeconds": 165,
        "thumbnailUrl": "https://i.ytimg.com/vi/yZ2pzeQpdMg/hqdefault.jpg"
      },
      {
        "title": "Aaoge Jab Tum",
        "artist": "Ustad Rashid Khan",
        "youtubeUrl": "https://www.youtube.com/watch?v=WPwTPhFMm3k",
        "youtubeId": "WPwTPhFMm3k",
        "durationSeconds": 291,
        "thumbnailUrl": "https://i.ytimg.com/vi/WPwTPhFMm3k/hqdefault.jpg"
      },
      {
        "title": "Dooriyan",
        "artist": "Mohit Chauhan",
        "youtubeUrl": "https://www.youtube.com/watch?v=kPtn26x8TZM",
        "youtubeId": "kPtn26x8TZM",
        "durationSeconds": 338,
        "thumbnailUrl": "https://i.ytimg.com/vi/kPtn26x8TZM/hqdefault.jpg"
      },
      {
        "title": "Kun Faya Kun",
        "artist": "A.R. Rahman, Javed Ali & Mohit Chauhan",
        "youtubeUrl": "https://www.youtube.com/watch?v=T94PHkuydcw",
        "youtubeId": "T94PHkuydcw",
        "durationSeconds": 381,
        "thumbnailUrl": "https://i.ytimg.com/vi/T94PHkuydcw/hqdefault.jpg"
      },
      {
        "title": "Kabira",
        "artist": "Tochi Raina & Rekha Bhardwaj",
        "youtubeUrl": "https://www.youtube.com/watch?v=jHNNMj5bNQw",
        "youtubeId": "jHNNMj5bNQw",
        "durationSeconds": 252,
        "thumbnailUrl": "https://i.ytimg.com/vi/jHNNMj5bNQw/hqdefault.jpg"
      },
      {
        "title": "Raabta",
        "artist": "Arijit Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=vEe-UgJvUHE",
        "youtubeId": "vEe-UgJvUHE",
        "durationSeconds": 234,
        "thumbnailUrl": "https://i.ytimg.com/vi/vEe-UgJvUHE/hqdefault.jpg"
      },
      {
        "title": "Tujhe Kitna Chahne Lage",
        "artist": "Arijit Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=AgX2II9si7w",
        "youtubeId": "AgX2II9si7w",
        "durationSeconds": 219,
        "thumbnailUrl": "https://i.ytimg.com/vi/AgX2II9si7w/hqdefault.jpg"
      },
      {
        "title": "Kesariya",
        "artist": "Arijit Singh & Pritam",
        "youtubeUrl": "https://www.youtube.com/watch?v=BddP6PYo2gs",
        "youtubeId": "BddP6PYo2gs",
        "durationSeconds": 173,
        "thumbnailUrl": "https://i.ytimg.com/vi/BddP6PYo2gs/hqdefault.jpg"
      },
      {
        "title": "Shayad",
        "artist": "Arijit Singh & Pritam",
        "youtubeUrl": "https://www.youtube.com/watch?v=MJyKN-8UncM",
        "youtubeId": "MJyKN-8UncM",
        "durationSeconds": 190,
        "thumbnailUrl": "https://i.ytimg.com/vi/MJyKN-8UncM/hqdefault.jpg"
      },
      {
        "title": "Nadaan Parinde",
        "artist": "A.R. Rahman & Mohit Chauhan",
        "youtubeUrl": "https://www.youtube.com/watch?v=6MgsHSAcI9k",
        "youtubeId": "6MgsHSAcI9k",
        "durationSeconds": 402,
        "thumbnailUrl": "https://i.ytimg.com/vi/6MgsHSAcI9k/hqdefault.jpg"
      },
      {
        "title": "Hawayein",
        "artist": "Arijit Singh & Pritam",
        "youtubeUrl": "https://www.youtube.com/watch?v=cYOB941gyXI",
        "youtubeId": "cYOB941gyXI",
        "durationSeconds": 292,
        "thumbnailUrl": "https://i.ytimg.com/vi/cYOB941gyXI/hqdefault.jpg"
      },
      {
        "title": "Raanjhanaa",
        "artist": "Jaswinder Singh & Shiraz Uppal",
        "youtubeUrl": "https://www.youtube.com/watch?v=vgm1u2gPxzw",
        "youtubeId": "vgm1u2gPxzw",
        "durationSeconds": 190,
        "thumbnailUrl": "https://i.ytimg.com/vi/vgm1u2gPxzw/hqdefault.jpg"
      },
      {
        "title": "Masakali",
        "artist": "Mohit Chauhan & A.R. Rahman",
        "youtubeUrl": "https://www.youtube.com/watch?v=SS3lIQdKP-A",
        "youtubeId": "SS3lIQdKP-A",
        "durationSeconds": 238,
        "thumbnailUrl": "https://i.ytimg.com/vi/SS3lIQdKP-A/hqdefault.jpg"
      },
      {
        "title": "Maula Mere Maula",
        "artist": "Roop Kumar Rathod",
        "youtubeUrl": "https://www.youtube.com/watch?v=l5sgIqzlPXc",
        "youtubeId": "l5sgIqzlPXc",
        "durationSeconds": 288,
        "thumbnailUrl": "https://i.ytimg.com/vi/l5sgIqzlPXc/hqdefault.jpg"
      },
      {
        "title": "Iktara",
        "artist": "Kavita Seth & Amitabh Bhattacharya",
        "youtubeUrl": "https://www.youtube.com/watch?v=ZlOZktsODpA",
        "youtubeId": "ZlOZktsODpA",
        "durationSeconds": 254,
        "thumbnailUrl": "https://i.ytimg.com/vi/ZlOZktsODpA/hqdefault.jpg"
      },
      {
        "title": "Pashmina",
        "artist": "Amit Trivedi",
        "youtubeUrl": "https://www.youtube.com/watch?v=uxTXp0-iZrY",
        "youtubeId": "uxTXp0-iZrY",
        "durationSeconds": 192,
        "thumbnailUrl": "https://i.ytimg.com/vi/uxTXp0-iZrY/hqdefault.jpg"
      }
    ]
  },
  {
    "id": "toote-dil-and-rain",
    "catalogNumber": "NO. 02",
    "title": "Toote Dil & Rain",
    "mood": "Sad",
    "category": "Sad",
    "subtitle": "Arijit Singh, Mohit Chauhan, B Praak, KK & The Local Train",
    "totalDurationLabel": "59m  12 tracks (from 24 vault)",
    "coverImage": "https://i.ytimg.com/vi/1poXN3jF3Bw/maxresdefault.jpg",
    "coverAspect": "16:9",
    "tracks": [
      {
        "title": "Agar Tum Saath Ho",
        "artist": "Alka Yagnik & Arijit Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=sK7riqg2mr4",
        "youtubeId": "sK7riqg2mr4",
        "durationSeconds": 342,
        "thumbnailUrl": "https://i.ytimg.com/vi/sK7riqg2mr4/hqdefault.jpg"
      },
      {
        "title": "Tune Jo Na Kaha",
        "artist": "Mohit Chauhan",
        "youtubeUrl": "https://www.youtube.com/watch?v=dTu5dTEzVM4",
        "youtubeId": "dTu5dTEzVM4",
        "durationSeconds": 144,
        "thumbnailUrl": "https://i.ytimg.com/vi/dTu5dTEzVM4/hqdefault.jpg"
      },
      {
        "title": "Mann Bharryaa 2.0",
        "artist": "B Praak",
        "youtubeUrl": "https://www.youtube.com/watch?v=1poXN3jF3Bw",
        "youtubeId": "1poXN3jF3Bw",
        "durationSeconds": 231,
        "thumbnailUrl": "https://i.ytimg.com/vi/1poXN3jF3Bw/hqdefault.jpg"
      },
      {
        "title": "Channa Mereya",
        "artist": "Arijit Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=qZX_AylI9VQ",
        "youtubeId": "qZX_AylI9VQ",
        "durationSeconds": 327,
        "thumbnailUrl": "https://i.ytimg.com/vi/qZX_AylI9VQ/hqdefault.jpg"
      },
      {
        "title": "Emptiness",
        "artist": "Gajendra Verma",
        "youtubeUrl": "https://www.youtube.com/watch?v=GDyJx9PGWSA",
        "youtubeId": "GDyJx9PGWSA",
        "durationSeconds": 276,
        "thumbnailUrl": "https://i.ytimg.com/vi/GDyJx9PGWSA/hqdefault.jpg"
      },
      {
        "title": "Kaise Hua",
        "artist": "Vishal Mishra",
        "youtubeUrl": "https://www.youtube.com/watch?v=WWXm39leYew",
        "youtubeId": "WWXm39leYew",
        "durationSeconds": 255,
        "thumbnailUrl": "https://i.ytimg.com/vi/WWXm39leYew/hqdefault.jpg"
      },
      {
        "title": "Tadap Tadap",
        "artist": "KK",
        "youtubeUrl": "https://www.youtube.com/watch?v=H4YOLNHFx0I",
        "youtubeId": "H4YOLNHFx0I",
        "durationSeconds": 260,
        "thumbnailUrl": "https://i.ytimg.com/vi/H4YOLNHFx0I/hqdefault.jpg"
      },
      {
        "title": "Main Rahoon Ya Na Rahoon",
        "artist": "Armaan Malik",
        "youtubeUrl": "https://www.youtube.com/watch?v=Dp6lbdoprZ0",
        "youtubeId": "Dp6lbdoprZ0",
        "durationSeconds": 407,
        "thumbnailUrl": "https://i.ytimg.com/vi/Dp6lbdoprZ0/hqdefault.jpg"
      },
      {
        "title": "Naina",
        "artist": "Arijit Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=80QJqq1udec",
        "youtubeId": "80QJqq1udec",
        "durationSeconds": 264,
        "thumbnailUrl": "https://i.ytimg.com/vi/80QJqq1udec/hqdefault.jpg"
      },
      {
        "title": "Abhi Mujh Mein Kahin",
        "artist": "Sonu Nigam",
        "youtubeUrl": "https://www.youtube.com/watch?v=usSA3mPzOJY",
        "youtubeId": "usSA3mPzOJY",
        "durationSeconds": 366,
        "thumbnailUrl": "https://i.ytimg.com/vi/usSA3mPzOJY/hqdefault.jpg"
      },
      {
        "title": "Aakhri Salaam",
        "artist": "The Local Train",
        "youtubeUrl": "https://www.youtube.com/watch?v=tufVrNJ9bX4",
        "youtubeId": "tufVrNJ9bX4",
        "durationSeconds": 282,
        "thumbnailUrl": "https://i.ytimg.com/vi/tufVrNJ9bX4/hqdefault.jpg"
      },
      {
        "title": "Phir Bhi Tumko Chaahunga",
        "artist": "Arijit Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=jQdDpRTVe9k",
        "youtubeId": "jQdDpRTVe9k",
        "durationSeconds": 362,
        "thumbnailUrl": "https://i.ytimg.com/vi/jQdDpRTVe9k/hqdefault.jpg"
      },
      {
        "title": "Khairiyat",
        "artist": "Arijit Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=9-AKLAfpjrI",
        "youtubeId": "9-AKLAfpjrI",
        "durationSeconds": 299,
        "thumbnailUrl": "https://i.ytimg.com/vi/9-AKLAfpjrI/hqdefault.jpg"
      },
      {
        "title": "Alvida",
        "artist": "KK",
        "youtubeUrl": "https://www.youtube.com/watch?v=hM9QDpLHhdw",
        "youtubeId": "hM9QDpLHhdw",
        "durationSeconds": 341,
        "thumbnailUrl": "https://i.ytimg.com/vi/hM9QDpLHhdw/hqdefault.jpg"
      },
      {
        "title": "Tujhe Bhula Diya",
        "artist": "Mohit Chauhan & Shekhar Ravjiani",
        "youtubeUrl": "https://www.youtube.com/watch?v=-Hb2DeHvvEg",
        "youtubeId": "-Hb2DeHvvEg",
        "durationSeconds": 259,
        "thumbnailUrl": "https://i.ytimg.com/vi/-Hb2DeHvvEg/hqdefault.jpg"
      },
      {
        "title": "Judaai",
        "artist": "Rekha Bhardwaj & Arijit Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=t2VaF0ZX65w",
        "youtubeId": "t2VaF0ZX65w",
        "durationSeconds": 272,
        "thumbnailUrl": "https://i.ytimg.com/vi/t2VaF0ZX65w/hqdefault.jpg"
      },
      {
        "title": "Hamari Adhuri Kahani",
        "artist": "Arijit Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=8sqDCkVgMbc",
        "youtubeId": "8sqDCkVgMbc",
        "durationSeconds": 399,
        "thumbnailUrl": "https://i.ytimg.com/vi/8sqDCkVgMbc/hqdefault.jpg"
      },
      {
        "title": "Dil De Diya Hai",
        "artist": "Anand Raj Anand",
        "youtubeUrl": "https://www.youtube.com/watch?v=-pcdVkpsb9c",
        "youtubeId": "-pcdVkpsb9c",
        "durationSeconds": 365,
        "thumbnailUrl": "https://i.ytimg.com/vi/-pcdVkpsb9c/hqdefault.jpg"
      },
      {
        "title": "Tera Yaar Hoon Main",
        "artist": "Arijit Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=EatzcaVJRMs",
        "youtubeId": "EatzcaVJRMs",
        "durationSeconds": 268,
        "thumbnailUrl": "https://i.ytimg.com/vi/EatzcaVJRMs/hqdefault.jpg"
      },
      {
        "title": "Bekhayali",
        "artist": "Sachet Tandon",
        "youtubeUrl": "https://www.youtube.com/watch?v=VOLKJJvfAbg",
        "youtubeId": "VOLKJJvfAbg",
        "durationSeconds": 354,
        "thumbnailUrl": "https://i.ytimg.com/vi/VOLKJJvfAbg/hqdefault.jpg"
      },
      {
        "title": "Kalank",
        "artist": "Arijit Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=5PoptCZnS6A",
        "youtubeId": "5PoptCZnS6A",
        "durationSeconds": 314,
        "thumbnailUrl": "https://i.ytimg.com/vi/5PoptCZnS6A/hqdefault.jpg"
      },
      {
        "title": "Dil Ibadat",
        "artist": "KK",
        "youtubeUrl": "https://www.youtube.com/watch?v=xzUVPN68Ym4",
        "youtubeId": "xzUVPN68Ym4",
        "durationSeconds": 229,
        "thumbnailUrl": "https://i.ytimg.com/vi/xzUVPN68Ym4/hqdefault.jpg"
      },
      {
        "title": "Humdard",
        "artist": "Arijit Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=FJ55SHCzt88",
        "youtubeId": "FJ55SHCzt88",
        "durationSeconds": 259,
        "thumbnailUrl": "https://i.ytimg.com/vi/FJ55SHCzt88/hqdefault.jpg"
      },
      {
        "title": "Ae Dil Hai Mushkil",
        "artist": "Arijit Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=6FURuLYrR_Q",
        "youtubeId": "6FURuLYrR_Q",
        "durationSeconds": 301,
        "thumbnailUrl": "https://i.ytimg.com/vi/6FURuLYrR_Q/hqdefault.jpg"
      }
    ]
  },
  {
    "id": "desi-house-party",
    "catalogNumber": "NO. 03",
    "title": "Desi House Party",
    "mood": "Party",
    "category": "Party",
    "subtitle": "Yo Yo Honey Singh, Diljit Dosanjh, AP Dhillon, Badshah & Karan Aujla",
    "totalDurationLabel": "51m  12 tracks (from 24 vault)",
    "coverImage": "https://i.ytimg.com/vi/FRWYs1sKfms/maxresdefault.jpg",
    "coverAspect": "16:9",
    "tracks": [
      {
        "title": "Subha Hone Na De",
        "artist": "Mika Singh & Shefali Alvares",
        "youtubeUrl": "https://www.youtube.com/watch?v=Y7G-tYRzwYY",
        "youtubeId": "Y7G-tYRzwYY",
        "durationSeconds": 272,
        "thumbnailUrl": "https://i.ytimg.com/vi/Y7G-tYRzwYY/hqdefault.jpg"
      },
      {
        "title": "Blue Eyes",
        "artist": "Yo Yo Honey Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=NbyHNASFi6U",
        "youtubeId": "NbyHNASFi6U",
        "durationSeconds": 243,
        "thumbnailUrl": "https://i.ytimg.com/vi/NbyHNASFi6U/hqdefault.jpg"
      },
      {
        "title": "Desi Kalakaar",
        "artist": "Yo Yo Honey Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=KhnVcAC5bIM",
        "youtubeId": "KhnVcAC5bIM",
        "durationSeconds": 598,
        "thumbnailUrl": "https://i.ytimg.com/vi/KhnVcAC5bIM/hqdefault.jpg"
      },
      {
        "title": "Angreji Beat",
        "artist": "Yo Yo Honey Singh & Gippy Grewal",
        "youtubeUrl": "https://www.youtube.com/watch?v=q0LehEw6EpM",
        "youtubeId": "q0LehEw6EpM",
        "durationSeconds": 133,
        "thumbnailUrl": "https://i.ytimg.com/vi/q0LehEw6EpM/hqdefault.jpg"
      },
      {
        "title": "Love Dose",
        "artist": "Yo Yo Honey Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=FRWYs1sKfms",
        "youtubeId": "FRWYs1sKfms",
        "durationSeconds": 301,
        "thumbnailUrl": "https://i.ytimg.com/vi/FRWYs1sKfms/hqdefault.jpg"
      },
      {
        "title": "Amplifier",
        "artist": "Imran Khan",
        "youtubeUrl": "https://www.youtube.com/watch?v=uuCFRaFWjwY",
        "youtubeId": "uuCFRaFWjwY",
        "durationSeconds": 233,
        "thumbnailUrl": "https://i.ytimg.com/vi/uuCFRaFWjwY/hqdefault.jpg"
      },
      {
        "title": "Brown Munde",
        "artist": "AP Dhillon & Gurinder Gill",
        "youtubeUrl": "https://www.youtube.com/watch?v=VNs_cCtdbPc",
        "youtubeId": "VNs_cCtdbPc",
        "durationSeconds": 268,
        "thumbnailUrl": "https://i.ytimg.com/vi/VNs_cCtdbPc/hqdefault.jpg"
      },
      {
        "title": "Kala Chashma",
        "artist": "Amar Arshi, Badshah & Neha Kakkar",
        "youtubeUrl": "https://www.youtube.com/watch?v=k4yXQkG2s1E",
        "youtubeId": "k4yXQkG2s1E",
        "durationSeconds": 174,
        "thumbnailUrl": "https://i.ytimg.com/vi/k4yXQkG2s1E/hqdefault.jpg"
      },
      {
        "title": "Proper Patola",
        "artist": "Diljit Dosanjh & Badshah",
        "youtubeUrl": "https://www.youtube.com/watch?v=GVhmynWOPoM",
        "youtubeId": "GVhmynWOPoM",
        "durationSeconds": 164,
        "thumbnailUrl": "https://i.ytimg.com/vi/GVhmynWOPoM/hqdefault.jpg"
      },
      {
        "title": "Dope Shope",
        "artist": "Yo Yo Honey Singh & Deep Money",
        "youtubeUrl": "https://www.youtube.com/watch?v=dHsV56I1GwE",
        "youtubeId": "dHsV56I1GwE",
        "durationSeconds": 192,
        "thumbnailUrl": "https://i.ytimg.com/vi/dHsV56I1GwE/hqdefault.jpg"
      },
      {
        "title": "High Heels",
        "artist": "Jaz Dhami & Yo Yo Honey Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=vdcrzeJ09nY",
        "youtubeId": "vdcrzeJ09nY",
        "durationSeconds": 218,
        "thumbnailUrl": "https://i.ytimg.com/vi/vdcrzeJ09nY/hqdefault.jpg"
      },
      {
        "title": "Badtameez Dil",
        "artist": "Benny Dayal & Shefali Alvares",
        "youtubeUrl": "https://www.youtube.com/watch?v=II2EO3Nw4m0",
        "youtubeId": "II2EO3Nw4m0",
        "durationSeconds": 271,
        "thumbnailUrl": "https://i.ytimg.com/vi/II2EO3Nw4m0/hqdefault.jpg"
      },
      {
        "title": "Tauba Tauba",
        "artist": "Karan Aujla",
        "youtubeUrl": "https://www.youtube.com/watch?v=LK7-_dgAVQE",
        "youtubeId": "LK7-_dgAVQE",
        "durationSeconds": 222,
        "thumbnailUrl": "https://i.ytimg.com/vi/LK7-_dgAVQE/hqdefault.jpg"
      },
      {
        "title": "Kar Gayi Chull",
        "artist": "Badshah & Fazilpuria",
        "youtubeUrl": "https://www.youtube.com/watch?v=NTHz9ephYTw",
        "youtubeId": "NTHz9ephYTw",
        "durationSeconds": 143,
        "thumbnailUrl": "https://i.ytimg.com/vi/NTHz9ephYTw/hqdefault.jpg"
      },
      {
        "title": "Dilbar",
        "artist": "Neha Kakkar & Dhvani Bhanushali",
        "youtubeUrl": "https://www.youtube.com/watch?v=JFcgOboQZ08",
        "youtubeId": "JFcgOboQZ08",
        "durationSeconds": 199,
        "thumbnailUrl": "https://i.ytimg.com/vi/JFcgOboQZ08/hqdefault.jpg"
      },
      {
        "title": "London Thumakda",
        "artist": "Labh Janjua & Neha Kakkar",
        "youtubeUrl": "https://www.youtube.com/watch?v=udra3Mfw2oo",
        "youtubeId": "udra3Mfw2oo",
        "durationSeconds": 215,
        "thumbnailUrl": "https://i.ytimg.com/vi/udra3Mfw2oo/hqdefault.jpg"
      },
      {
        "title": "Lungi Dance",
        "artist": "Yo Yo Honey Singh",
        "youtubeUrl": "https://www.youtube.com/watch?v=fbwCgt1hMD4",
        "youtubeId": "fbwCgt1hMD4",
        "durationSeconds": 212,
        "thumbnailUrl": "https://i.ytimg.com/vi/fbwCgt1hMD4/hqdefault.jpg"
      },
      {
        "title": "Excuses",
        "artist": "AP Dhillon & Intense",
        "youtubeUrl": "https://www.youtube.com/watch?v=vX2cDW8LUWk",
        "youtubeId": "vX2cDW8LUWk",
        "durationSeconds": 177,
        "thumbnailUrl": "https://i.ytimg.com/vi/vX2cDW8LUWk/hqdefault.jpg"
      },
      {
        "title": "Born to Shine",
        "artist": "Diljit Dosanjh",
        "youtubeUrl": "https://www.youtube.com/watch?v=dCmp56tSSmA",
        "youtubeId": "dCmp56tSSmA",
        "durationSeconds": 218,
        "thumbnailUrl": "https://i.ytimg.com/vi/dCmp56tSSmA/hqdefault.jpg"
      },
      {
        "title": "Lover",
        "artist": "Diljit Dosanjh",
        "youtubeUrl": "https://www.youtube.com/watch?v=mH_LFkWxpI0",
        "youtubeId": "mH_LFkWxpI0",
        "durationSeconds": 188,
        "thumbnailUrl": "https://i.ytimg.com/vi/mH_LFkWxpI0/hqdefault.jpg"
      },
      {
        "title": "Softly",
        "artist": "Karan Aujla",
        "youtubeUrl": "https://www.youtube.com/watch?v=cWMxCE2HTag",
        "youtubeId": "cWMxCE2HTag",
        "durationSeconds": 171,
        "thumbnailUrl": "https://i.ytimg.com/vi/cWMxCE2HTag/hqdefault.jpg"
      },
      {
        "title": "DJ Waley Babu",
        "artist": "Badshah & Aastha Gill",
        "youtubeUrl": "https://www.youtube.com/watch?v=OulN7vTDq1I",
        "youtubeId": "OulN7vTDq1I",
        "durationSeconds": 156,
        "thumbnailUrl": "https://i.ytimg.com/vi/OulN7vTDq1I/hqdefault.jpg"
      },
      {
        "title": "Gallan Goodiyaan",
        "artist": "Yashita Sharma & Shankar Ehsaan Loy",
        "youtubeUrl": "https://www.youtube.com/watch?v=jCEdTq3j-0U",
        "youtubeId": "jCEdTq3j-0U",
        "durationSeconds": 279,
        "thumbnailUrl": "https://i.ytimg.com/vi/jCEdTq3j-0U/hqdefault.jpg"
      },
      {
        "title": "Sooraj Dooba Hain",
        "artist": "Arijit Singh & Aditi Singh Sharma",
        "youtubeUrl": "https://www.youtube.com/watch?v=nJZcbidTutE",
        "youtubeId": "nJZcbidTutE",
        "durationSeconds": 248,
        "thumbnailUrl": "https://i.ytimg.com/vi/nJZcbidTutE/hqdefault.jpg"
      }
    ]
  },
  {
    "id": "raat-bhar-padhai",
    "catalogNumber": "NO. 04",
    "title": "Raat Bhar Padhai",
    "mood": "Study",
    "category": "Study",
    "subtitle": "Anuv Jain, The Local Train, Prateek Kuhad, Ritviz & Amit Trivedi",
    "totalDurationLabel": "51m  12 tracks (from 24 vault)",
    "coverImage": "https://i.ytimg.com/vi/U77d9912lrw/maxresdefault.jpg",
    "coverAspect": "16:9",
    "tracks": [
      {
        "title": "Udd Gaye",
        "artist": "Ritviz",
        "youtubeUrl": "https://www.youtube.com/watch?v=0gosur3db5I",
        "youtubeId": "0gosur3db5I",
        "durationSeconds": 261,
        "thumbnailUrl": "https://i.ytimg.com/vi/0gosur3db5I/hqdefault.jpg"
      },
      {
        "title": "Iktara (Acoustic)",
        "artist": "Amit Trivedi & Kavita Seth",
        "youtubeUrl": "https://www.youtube.com/watch?v=5IeducGGP1o",
        "youtubeId": "5IeducGGP1o",
        "durationSeconds": 231,
        "thumbnailUrl": "https://i.ytimg.com/vi/5IeducGGP1o/hqdefault.jpg"
      },
      {
        "title": "Aaftaab",
        "artist": "The Local Train",
        "youtubeUrl": "https://www.youtube.com/watch?v=U77d9912lrw",
        "youtubeId": "U77d9912lrw",
        "durationSeconds": 235,
        "thumbnailUrl": "https://i.ytimg.com/vi/U77d9912lrw/hqdefault.jpg"
      },
      {
        "title": "Kinare",
        "artist": "Mohan Kanan & Amit Trivedi",
        "youtubeUrl": "https://www.youtube.com/watch?v=77kLWFG4wYA",
        "youtubeId": "77kLWFG4wYA",
        "durationSeconds": 197,
        "thumbnailUrl": "https://i.ytimg.com/vi/77kLWFG4wYA/hqdefault.jpg"
      },
      {
        "title": "Alag Aasmaan",
        "artist": "Anuv Jain",
        "youtubeUrl": "https://www.youtube.com/watch?v=vA86QFrXoho",
        "youtubeId": "vA86QFrXoho",
        "durationSeconds": 226,
        "thumbnailUrl": "https://i.ytimg.com/vi/vA86QFrXoho/hqdefault.jpg"
      },
      {
        "title": "Kun Faya Kun (Instrumental Vibe)",
        "artist": "A.R. Rahman",
        "youtubeUrl": "https://www.youtube.com/watch?v=ZYGyuaEU2aA",
        "youtubeId": "ZYGyuaEU2aA",
        "durationSeconds": 422,
        "thumbnailUrl": "https://i.ytimg.com/vi/ZYGyuaEU2aA/hqdefault.jpg"
      },
      {
        "title": "Choo Lo",
        "artist": "The Local Train",
        "youtubeUrl": "https://www.youtube.com/watch?v=sFMRqxCexDk",
        "youtubeId": "sFMRqxCexDk",
        "durationSeconds": 234,
        "thumbnailUrl": "https://i.ytimg.com/vi/sFMRqxCexDk/hqdefault.jpg"
      },
      {
        "title": "Sage",
        "artist": "Ritviz",
        "youtubeUrl": "https://www.youtube.com/watch?v=koEh18NcaDY",
        "youtubeId": "koEh18NcaDY",
        "durationSeconds": 245,
        "thumbnailUrl": "https://i.ytimg.com/vi/koEh18NcaDY/hqdefault.jpg"
      },
      {
        "title": "cold/mess",
        "artist": "Prateek Kuhad",
        "youtubeUrl": "https://www.youtube.com/watch?v=5cAyu5am4Fk",
        "youtubeId": "5cAyu5am4Fk",
        "durationSeconds": 282,
        "thumbnailUrl": "https://i.ytimg.com/vi/5cAyu5am4Fk/hqdefault.jpg"
      },
      {
        "title": "Sham",
        "artist": "Amit Trivedi & Nikhil D Souza",
        "youtubeUrl": "https://www.youtube.com/watch?v=vNSwdLu_ieI",
        "youtubeId": "vNSwdLu_ieI",
        "durationSeconds": 287,
        "thumbnailUrl": "https://i.ytimg.com/vi/vNSwdLu_ieI/hqdefault.jpg"
      },
      {
        "title": "Baarishein",
        "artist": "Anuv Jain",
        "youtubeUrl": "https://www.youtube.com/watch?v=PJWemSzExXs",
        "youtubeId": "PJWemSzExXs",
        "durationSeconds": 208,
        "thumbnailUrl": "https://i.ytimg.com/vi/PJWemSzExXs/hqdefault.jpg"
      },
      {
        "title": "Kho Gaye Hum Kahan",
        "artist": "Jasleen Royal & Prateek Kuhad",
        "youtubeUrl": "https://www.youtube.com/watch?v=vt4jX0iRgCg",
        "youtubeId": "vt4jX0iRgCg",
        "durationSeconds": 255,
        "thumbnailUrl": "https://i.ytimg.com/vi/vt4jX0iRgCg/hqdefault.jpg"
      },
      {
        "title": "Kasoor",
        "artist": "Prateek Kuhad",
        "youtubeUrl": "https://www.youtube.com/watch?v=BmUe3-sfr7E",
        "youtubeId": "BmUe3-sfr7E",
        "durationSeconds": 210,
        "thumbnailUrl": "https://i.ytimg.com/vi/BmUe3-sfr7E/hqdefault.jpg"
      },
      {
        "title": "Liggi",
        "artist": "Ritviz",
        "youtubeUrl": "https://www.youtube.com/watch?v=BXICjrqJ-SY",
        "youtubeId": "BXICjrqJ-SY",
        "durationSeconds": 184,
        "thumbnailUrl": "https://i.ytimg.com/vi/BXICjrqJ-SY/hqdefault.jpg"
      },
      {
        "title": "Gul",
        "artist": "Anuv Jain",
        "youtubeUrl": "https://www.youtube.com/watch?v=SmaY7RfBgas",
        "youtubeId": "SmaY7RfBgas",
        "durationSeconds": 225,
        "thumbnailUrl": "https://i.ytimg.com/vi/SmaY7RfBgas/hqdefault.jpg"
      },
      {
        "title": "Husn",
        "artist": "Anuv Jain",
        "youtubeUrl": "https://www.youtube.com/watch?v=gJLVTKhTnog",
        "youtubeId": "gJLVTKhTnog",
        "durationSeconds": 240,
        "thumbnailUrl": "https://i.ytimg.com/vi/gJLVTKhTnog/hqdefault.jpg"
      },
      {
        "title": "Dil Mere",
        "artist": "The Local Train",
        "youtubeUrl": "https://www.youtube.com/watch?v=qLCLvzTGFVM",
        "youtubeId": "qLCLvzTGFVM",
        "durationSeconds": 261,
        "thumbnailUrl": "https://i.ytimg.com/vi/qLCLvzTGFVM/hqdefault.jpg"
      },
      {
        "title": "Waqt Ki Baatein",
        "artist": "Dream Note",
        "youtubeUrl": "https://www.youtube.com/watch?v=b-K4oDRk04M",
        "youtubeId": "b-K4oDRk04M",
        "durationSeconds": 298,
        "thumbnailUrl": "https://i.ytimg.com/vi/b-K4oDRk04M/hqdefault.jpg"
      },
      {
        "title": "Shaayad (Lofi Acoustic)",
        "artist": "Taba Chake",
        "youtubeUrl": "https://www.youtube.com/watch?v=OJLRRMye4YI",
        "youtubeId": "OJLRRMye4YI",
        "durationSeconds": 174,
        "thumbnailUrl": "https://i.ytimg.com/vi/OJLRRMye4YI/hqdefault.jpg"
      },
      {
        "title": "Khaabon Ke Parinday",
        "artist": "Mohit Chauhan & Alyssa Mendonsa",
        "youtubeUrl": "https://www.youtube.com/watch?v=R0XjwtP_iTY",
        "youtubeId": "R0XjwtP_iTY",
        "durationSeconds": 238,
        "thumbnailUrl": "https://i.ytimg.com/vi/R0XjwtP_iTY/hqdefault.jpg"
      },
      {
        "title": "Ilahi",
        "artist": "Arijit Singh & Pritam",
        "youtubeUrl": "https://www.youtube.com/watch?v=fdubeMFwuGs",
        "youtubeId": "fdubeMFwuGs",
        "durationSeconds": 204,
        "thumbnailUrl": "https://i.ytimg.com/vi/fdubeMFwuGs/hqdefault.jpg"
      },
      {
        "title": "Safarnama",
        "artist": "Lucky Ali",
        "youtubeUrl": "https://www.youtube.com/watch?v=sOhESxhibAM",
        "youtubeId": "sOhESxhibAM",
        "durationSeconds": 252,
        "thumbnailUrl": "https://i.ytimg.com/vi/sOhESxhibAM/hqdefault.jpg"
      },
      {
        "title": "O Sanam",
        "artist": "Lucky Ali",
        "youtubeUrl": "https://www.youtube.com/watch?v=dWqb-WqbGh8",
        "youtubeId": "dWqb-WqbGh8",
        "durationSeconds": 257,
        "thumbnailUrl": "https://i.ytimg.com/vi/dWqb-WqbGh8/hqdefault.jpg"
      },
      {
        "title": "Zinda",
        "artist": "Amit Trivedi",
        "youtubeUrl": "https://www.youtube.com/watch?v=cgHLvt0rxmM",
        "youtubeId": "cgHLvt0rxmM",
        "durationSeconds": 302,
        "thumbnailUrl": "https://i.ytimg.com/vi/cgHLvt0rxmM/hqdefault.jpg"
      }
    ]
  },
  {
    "id": "2000s-bollywood-gold",
    "catalogNumber": "NO. 05",
    "title": "2000s Bollywood Gold",
    "mood": "Romantic",
    "category": "Romantic",
    "subtitle": "KK, Atif Aslam, Mohit Chauhan, Sonu Nigam, Shaan & Pritam",
    "totalDurationLabel": "56m  12 tracks (from 24 vault)",
    "coverImage": "https://i.ytimg.com/vi/-kI769Xigik/maxresdefault.jpg",
    "coverAspect": "16:9",
    "tracks": [
      {
        "title": "Zara Sa",
        "artist": "KK & Pritam",
        "youtubeUrl": "https://www.youtube.com/watch?v=NvkTqQCift4",
        "youtubeId": "NvkTqQCift4",
        "durationSeconds": 369,
        "thumbnailUrl": "https://i.ytimg.com/vi/NvkTqQCift4/hqdefault.jpg"
      },
      {
        "title": "Tu Hi Meri Shab Hai",
        "artist": "KK & Pritam",
        "youtubeUrl": "https://www.youtube.com/watch?v=mWBvudKcByg",
        "youtubeId": "mWBvudKcByg",
        "durationSeconds": 402,
        "thumbnailUrl": "https://i.ytimg.com/vi/mWBvudKcByg/hqdefault.jpg"
      },
      {
        "title": "Pehli Nazar Mein",
        "artist": "Atif Aslam & Pritam",
        "youtubeUrl": "https://www.youtube.com/watch?v=BadBAMnPX0I",
        "youtubeId": "BadBAMnPX0I",
        "durationSeconds": 216,
        "thumbnailUrl": "https://i.ytimg.com/vi/BadBAMnPX0I/hqdefault.jpg"
      },
      {
        "title": "Labon Ko",
        "artist": "KK & Pritam",
        "youtubeUrl": "https://www.youtube.com/watch?v=-FP2Cmc7zj4",
        "youtubeId": "-FP2Cmc7zj4",
        "durationSeconds": 336,
        "thumbnailUrl": "https://i.ytimg.com/vi/-FP2Cmc7zj4/hqdefault.jpg"
      },
      {
        "title": "Pee Loon",
        "artist": "Mohit Chauhan & Pritam",
        "youtubeUrl": "https://www.youtube.com/watch?v=D8XFTglfSMg",
        "youtubeId": "D8XFTglfSMg",
        "durationSeconds": 256,
        "thumbnailUrl": "https://i.ytimg.com/vi/D8XFTglfSMg/hqdefault.jpg"
      },
      {
        "title": "Khuda Jaane",
        "artist": "KK & Shilpa Rao",
        "youtubeUrl": "https://www.youtube.com/watch?v=cmMiyZaSELo",
        "youtubeId": "cmMiyZaSELo",
        "durationSeconds": 314,
        "thumbnailUrl": "https://i.ytimg.com/vi/cmMiyZaSELo/hqdefault.jpg"
      },
      {
        "title": "Kal Ho Naa Ho",
        "artist": "Sonu Nigam",
        "youtubeUrl": "https://www.youtube.com/watch?v=g0eO74UmRBs",
        "youtubeId": "g0eO74UmRBs",
        "durationSeconds": 288,
        "thumbnailUrl": "https://i.ytimg.com/vi/g0eO74UmRBs/hqdefault.jpg"
      },
      {
        "title": "Aankhon Mein Teri (Ajab Si)",
        "artist": "KK",
        "youtubeUrl": "https://www.youtube.com/watch?v=2drIKUOCZxU",
        "youtubeId": "2drIKUOCZxU",
        "durationSeconds": 111,
        "thumbnailUrl": "https://i.ytimg.com/vi/2drIKUOCZxU/hqdefault.jpg"
      },
      {
        "title": "Beete Lamhein",
        "artist": "KK",
        "youtubeUrl": "https://www.youtube.com/watch?v=UlacMvx_VYk",
        "youtubeId": "UlacMvx_VYk",
        "durationSeconds": 299,
        "thumbnailUrl": "https://i.ytimg.com/vi/UlacMvx_VYk/hqdefault.jpg"
      },
      {
        "title": "Tujh Mein Rab Dikhta Hai",
        "artist": "Roop Kumar Rathod",
        "youtubeUrl": "https://www.youtube.com/watch?v=qoq8B8ThgEM",
        "youtubeId": "qoq8B8ThgEM",
        "durationSeconds": 282,
        "thumbnailUrl": "https://i.ytimg.com/vi/qoq8B8ThgEM/hqdefault.jpg"
      },
      {
        "title": "Dil Ibaadat",
        "artist": "KK & Pritam",
        "youtubeUrl": "https://www.youtube.com/watch?v=xzUVPN68Ym4",
        "youtubeId": "xzUVPN68Ym4",
        "durationSeconds": 229,
        "thumbnailUrl": "https://i.ytimg.com/vi/xzUVPN68Ym4/hqdefault.jpg"
      },
      {
        "title": "Chand Sifarish",
        "artist": "Shaan & Kailash Kher",
        "youtubeUrl": "https://www.youtube.com/watch?v=zWEOx7TSM6I",
        "youtubeId": "zWEOx7TSM6I",
        "durationSeconds": 277,
        "thumbnailUrl": "https://i.ytimg.com/vi/zWEOx7TSM6I/hqdefault.jpg"
      },
      {
        "title": "Guzarish",
        "artist": "Javed Ali & Sonu Nigam",
        "youtubeUrl": "https://www.youtube.com/watch?v=ztPa6vkM-yY",
        "youtubeId": "ztPa6vkM-yY",
        "durationSeconds": 307,
        "thumbnailUrl": "https://i.ytimg.com/vi/ztPa6vkM-yY/hqdefault.jpg"
      },
      {
        "title": "Suraj Hua Maddham",
        "artist": "Sonu Nigam & Alka Yagnik",
        "youtubeUrl": "https://www.youtube.com/watch?v=L0zKs8i7Nc8",
        "youtubeId": "L0zKs8i7Nc8",
        "durationSeconds": 478,
        "thumbnailUrl": "https://i.ytimg.com/vi/L0zKs8i7Nc8/hqdefault.jpg"
      },
      {
        "title": "Kuch Khaas",
        "artist": "Mohit Chauhan & Neha Bhasin",
        "youtubeUrl": "https://www.youtube.com/watch?v=O7tvHh3MPSs",
        "youtubeId": "O7tvHh3MPSs",
        "durationSeconds": 315,
        "thumbnailUrl": "https://i.ytimg.com/vi/O7tvHh3MPSs/hqdefault.jpg"
      },
      {
        "title": "Bheegi Si Bhaagi Si",
        "artist": "Mohit Chauhan & Antara Mitra",
        "youtubeUrl": "https://www.youtube.com/watch?v=yHWPO9DDnsk",
        "youtubeId": "yHWPO9DDnsk",
        "durationSeconds": 258,
        "thumbnailUrl": "https://i.ytimg.com/vi/yHWPO9DDnsk/hqdefault.jpg"
      },
      {
        "title": "Haan Tu Hain",
        "artist": "KK & Pritam",
        "youtubeUrl": "https://www.youtube.com/watch?v=yiRIBK1clp8",
        "youtubeId": "yiRIBK1clp8",
        "durationSeconds": 196,
        "thumbnailUrl": "https://i.ytimg.com/vi/yiRIBK1clp8/hqdefault.jpg"
      },
      {
        "title": "Tere Liye",
        "artist": "Atif Aslam & Shreya Ghoshal",
        "youtubeUrl": "https://www.youtube.com/watch?v=AlvUuGJccKs",
        "youtubeId": "AlvUuGJccKs",
        "durationSeconds": 301,
        "thumbnailUrl": "https://i.ytimg.com/vi/AlvUuGJccKs/hqdefault.jpg"
      },
      {
        "title": "Subhanallah",
        "artist": "Sreerama Chandra & Shilpa Rao",
        "youtubeUrl": "https://www.youtube.com/watch?v=QYO6AlxiRE4",
        "youtubeId": "QYO6AlxiRE4",
        "durationSeconds": 206,
        "thumbnailUrl": "https://i.ytimg.com/vi/QYO6AlxiRE4/hqdefault.jpg"
      },
      {
        "title": "Mitwa",
        "artist": "Shafqat Amanat Ali",
        "youtubeUrl": "https://www.youtube.com/watch?v=ru_5PA8cwkE",
        "youtubeId": "ru_5PA8cwkE",
        "durationSeconds": 361,
        "thumbnailUrl": "https://i.ytimg.com/vi/ru_5PA8cwkE/hqdefault.jpg"
      },
      {
        "title": "Main Agar Kahoon",
        "artist": "Sonu Nigam & Shreya Ghoshal",
        "youtubeUrl": "https://www.youtube.com/watch?v=DAYszemgPxc",
        "youtubeId": "DAYszemgPxc",
        "durationSeconds": 329,
        "thumbnailUrl": "https://i.ytimg.com/vi/DAYszemgPxc/hqdefault.jpg"
      },
      {
        "title": "Bakhuda Tumhi Ho",
        "artist": "Atif Aslam & Alka Yagnik",
        "youtubeUrl": "https://www.youtube.com/watch?v=-kI769Xigik",
        "youtubeId": "-kI769Xigik",
        "durationSeconds": 283,
        "thumbnailUrl": "https://i.ytimg.com/vi/-kI769Xigik/hqdefault.jpg"
      },
      {
        "title": "Tera Hone Laga Hoon",
        "artist": "Atif Aslam & Alisha Chinai",
        "youtubeUrl": "https://www.youtube.com/watch?v=rTuxUAuJRyY",
        "youtubeId": "rTuxUAuJRyY",
        "durationSeconds": 299,
        "thumbnailUrl": "https://i.ytimg.com/vi/rTuxUAuJRyY/hqdefault.jpg"
      },
      {
        "title": "Sajda",
        "artist": "Rahat Fateh Ali Khan & Richa Sharma",
        "youtubeUrl": "https://www.youtube.com/watch?v=3rPEWcY6Oww",
        "youtubeId": "3rPEWcY6Oww",
        "durationSeconds": 299,
        "thumbnailUrl": "https://i.ytimg.com/vi/3rPEWcY6Oww/hqdefault.jpg"
      }
    ]
  },
  {
    "id": "midnight-english-hits",
    "catalogNumber": "NO. 06",
    "title": "Midnight English Hits",
    "mood": "English",
    "category": "English",
    "subtitle": "The Weeknd, Coldplay, Cigarettes After Sex, Tame Impala & Arctic Monkeys",
    "totalDurationLabel": "53m  12 tracks (from 24 vault)",
    "coverImage": "https://i.ytimg.com/vi/XXYlFuWEuKI/maxresdefault.jpg",
    "coverAspect": "16:9",
    "tracks": [
      {
        "title": "Starboy",
        "artist": "The Weeknd ft. Daft Punk",
        "youtubeUrl": "https://www.youtube.com/watch?v=34Na4j8AVgA",
        "youtubeId": "34Na4j8AVgA",
        "durationSeconds": 274,
        "thumbnailUrl": "https://i.ytimg.com/vi/34Na4j8AVgA/hqdefault.jpg"
      },
      {
        "title": "Apocalypse",
        "artist": "Cigarettes After Sex",
        "youtubeUrl": "https://www.youtube.com/watch?v=sElE_BfQ67s",
        "youtubeId": "sElE_BfQ67s",
        "durationSeconds": 291,
        "thumbnailUrl": "https://i.ytimg.com/vi/sElE_BfQ67s/hqdefault.jpg"
      },
      {
        "title": "Yellow",
        "artist": "Coldplay",
        "youtubeUrl": "https://www.youtube.com/watch?v=yKNxeF4KMsY",
        "youtubeId": "yKNxeF4KMsY",
        "durationSeconds": 273,
        "thumbnailUrl": "https://i.ytimg.com/vi/yKNxeF4KMsY/hqdefault.jpg"
      },
      {
        "title": "Blinding Lights",
        "artist": "The Weeknd",
        "youtubeUrl": "https://www.youtube.com/watch?v=4NRXx6U8ABQ",
        "youtubeId": "4NRXx6U8ABQ",
        "durationSeconds": 263,
        "thumbnailUrl": "https://i.ytimg.com/vi/4NRXx6U8ABQ/hqdefault.jpg"
      },
      {
        "title": "Sunflower",
        "artist": "Post Malone & Swae Lee",
        "youtubeUrl": "https://www.youtube.com/watch?v=ApXoWvfEYVU",
        "youtubeId": "ApXoWvfEYVU",
        "durationSeconds": 162,
        "thumbnailUrl": "https://i.ytimg.com/vi/ApXoWvfEYVU/hqdefault.jpg"
      },
      {
        "title": "Sweater Weather",
        "artist": "The Neighbourhood",
        "youtubeUrl": "https://www.youtube.com/watch?v=GCdwKhTtNNw",
        "youtubeId": "GCdwKhTtNNw",
        "durationSeconds": 253,
        "thumbnailUrl": "https://i.ytimg.com/vi/GCdwKhTtNNw/hqdefault.jpg"
      },
      {
        "title": "The Less I Know The Better",
        "artist": "Tame Impala",
        "youtubeUrl": "https://www.youtube.com/watch?v=sBzrzS1Ag_g",
        "youtubeId": "sBzrzS1Ag_g",
        "durationSeconds": 343,
        "thumbnailUrl": "https://i.ytimg.com/vi/sBzrzS1Ag_g/hqdefault.jpg"
      },
      {
        "title": "Midnight City",
        "artist": "M83",
        "youtubeUrl": "https://www.youtube.com/watch?v=dX3k_QDnzHE",
        "youtubeId": "dX3k_QDnzHE",
        "durationSeconds": 244,
        "thumbnailUrl": "https://i.ytimg.com/vi/dX3k_QDnzHE/hqdefault.jpg"
      },
      {
        "title": "505",
        "artist": "Arctic Monkeys",
        "youtubeUrl": "https://www.youtube.com/watch?v=MrmPDUvKyLs",
        "youtubeId": "MrmPDUvKyLs",
        "durationSeconds": 255,
        "thumbnailUrl": "https://i.ytimg.com/vi/MrmPDUvKyLs/hqdefault.jpg"
      },
      {
        "title": "Save Your Tears",
        "artist": "The Weeknd",
        "youtubeUrl": "https://www.youtube.com/watch?v=XXYlFuWEuKI",
        "youtubeId": "XXYlFuWEuKI",
        "durationSeconds": 249,
        "thumbnailUrl": "https://i.ytimg.com/vi/XXYlFuWEuKI/hqdefault.jpg"
      },
      {
        "title": "Space Song",
        "artist": "Beach House",
        "youtubeUrl": "https://www.youtube.com/watch?v=RBtlPT23PTM",
        "youtubeId": "RBtlPT23PTM",
        "durationSeconds": 321,
        "thumbnailUrl": "https://i.ytimg.com/vi/RBtlPT23PTM/hqdefault.jpg"
      },
      {
        "title": "Die For You",
        "artist": "The Weeknd",
        "youtubeUrl": "https://www.youtube.com/watch?v=2AH5l-vrY9Q",
        "youtubeId": "2AH5l-vrY9Q",
        "durationSeconds": 261,
        "thumbnailUrl": "https://i.ytimg.com/vi/2AH5l-vrY9Q/hqdefault.jpg"
      },
      {
        "title": "The Scientist",
        "artist": "Coldplay",
        "youtubeUrl": "https://www.youtube.com/watch?v=RB-RcX5DS5A",
        "youtubeId": "RB-RcX5DS5A",
        "durationSeconds": 266,
        "thumbnailUrl": "https://i.ytimg.com/vi/RB-RcX5DS5A/hqdefault.jpg"
      },
      {
        "title": "Fix You",
        "artist": "Coldplay",
        "youtubeUrl": "https://www.youtube.com/watch?v=k4V3Mo61fJM",
        "youtubeId": "k4V3Mo61fJM",
        "durationSeconds": 294,
        "thumbnailUrl": "https://i.ytimg.com/vi/k4V3Mo61fJM/hqdefault.jpg"
      },
      {
        "title": "Borderline",
        "artist": "Tame Impala",
        "youtubeUrl": "https://www.youtube.com/watch?v=2g5xkLqIElU",
        "youtubeId": "2g5xkLqIElU",
        "durationSeconds": 238,
        "thumbnailUrl": "https://i.ytimg.com/vi/2g5xkLqIElU/hqdefault.jpg"
      },
      {
        "title": "Do I Wanna Know?",
        "artist": "Arctic Monkeys",
        "youtubeUrl": "https://www.youtube.com/watch?v=bpOSxM0rNPM",
        "youtubeId": "bpOSxM0rNPM",
        "durationSeconds": 266,
        "thumbnailUrl": "https://i.ytimg.com/vi/bpOSxM0rNPM/hqdefault.jpg"
      },
      {
        "title": "Circles",
        "artist": "Post Malone",
        "youtubeUrl": "https://www.youtube.com/watch?v=wXhTHyIgQ_U",
        "youtubeId": "wXhTHyIgQ_U",
        "durationSeconds": 227,
        "thumbnailUrl": "https://i.ytimg.com/vi/wXhTHyIgQ_U/hqdefault.jpg"
      },
      {
        "title": "Cry",
        "artist": "Cigarettes After Sex",
        "youtubeUrl": "https://www.youtube.com/watch?v=3XqqkrJENB4",
        "youtubeId": "3XqqkrJENB4",
        "durationSeconds": 257,
        "thumbnailUrl": "https://i.ytimg.com/vi/3XqqkrJENB4/hqdefault.jpg"
      },
      {
        "title": "Nightcall",
        "artist": "Kavinsky",
        "youtubeUrl": "https://www.youtube.com/watch?v=MV_3Dpw-BRY",
        "youtubeId": "MV_3Dpw-BRY",
        "durationSeconds": 257,
        "thumbnailUrl": "https://i.ytimg.com/vi/MV_3Dpw-BRY/hqdefault.jpg"
      },
      {
        "title": "Resonance",
        "artist": "HOME",
        "youtubeUrl": "https://www.youtube.com/watch?v=8GW6sLrK40k",
        "youtubeId": "8GW6sLrK40k",
        "durationSeconds": 213,
        "thumbnailUrl": "https://i.ytimg.com/vi/8GW6sLrK40k/hqdefault.jpg"
      },
      {
        "title": "After Hours",
        "artist": "The Weeknd",
        "youtubeUrl": "https://www.youtube.com/watch?v=ygTZZpVkmKg",
        "youtubeId": "ygTZZpVkmKg",
        "durationSeconds": 362,
        "thumbnailUrl": "https://i.ytimg.com/vi/ygTZZpVkmKg/hqdefault.jpg"
      },
      {
        "title": "Sparks",
        "artist": "Coldplay",
        "youtubeUrl": "https://www.youtube.com/watch?v=Ar48yzjn1PE",
        "youtubeId": "Ar48yzjn1PE",
        "durationSeconds": 228,
        "thumbnailUrl": "https://i.ytimg.com/vi/Ar48yzjn1PE/hqdefault.jpg"
      },
      {
        "title": "Let It Happen",
        "artist": "Tame Impala",
        "youtubeUrl": "https://www.youtube.com/watch?v=pFptt7Cargc",
        "youtubeId": "pFptt7Cargc",
        "durationSeconds": 257,
        "thumbnailUrl": "https://i.ytimg.com/vi/pFptt7Cargc/hqdefault.jpg"
      },
      {
        "title": "Chamber Of Reflection",
        "artist": "Mac DeMarco",
        "youtubeUrl": "https://www.youtube.com/watch?v=MJoSyNdffGo",
        "youtubeId": "MJoSyNdffGo",
        "durationSeconds": 232,
        "thumbnailUrl": "https://i.ytimg.com/vi/MJoSyNdffGo/hqdefault.jpg"
      }
    ]
  }
];

/**
 * Randomly shuffles a mood vault via Fisher-Yates and samples `count` distinct tracks (~45-60 minutes).
 */
export function sampleFreshRoomQueue(tapeIdOrCategory: string, count = 12): StarterTrack[] {
  const normalized = (tapeIdOrCategory || '').trim().toLowerCase();
  const matchingVaults = STARTER_TAPES.filter(
    (t) =>
      t.id.toLowerCase() === normalized ||
      t.title.toLowerCase() === normalized ||
      t.mood.toLowerCase() === normalized ||
      t.category.toLowerCase() === normalized
  );

  const poolSource = matchingVaults.length > 0
    ? matchingVaults.flatMap((v) => v.tracks)
    : STARTER_TAPES[0].tracks;

  const dedupedMap = new Map<string, StarterTrack>();
  for (const track of poolSource) {
    if (track.youtubeId && !dedupedMap.has(track.youtubeId)) {
      dedupedMap.set(track.youtubeId, track);
    }
  }

  const pool = Array.from(dedupedMap.values());
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  return pool.slice(0, Math.min(count, pool.length));
}
