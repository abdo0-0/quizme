/* Quizme · catalogue of subjects and lectures.
   `pages` is the lecture's page range in the book. Only Hernia is confirmed
   (68-78, from its question file); the rest are blank until the book's
   pagination for those chapters is known. When a lecture file loads, the app
   fills the range from its questions, so blanks are not shown to anyone. */

window.QBANK_INDEX = {
  subjects: [
    {
      id: "adult-nursing",
      name_ar: "تمريض البالغين",
      name_en: "Adult Nursing",
      available: true,
      lectures: [
        { id: "adult-preoperative",    name_ar: "التمريض قبل الجراحة",        name_en: "Preoperative",        pages: "2-30", count: 50   },
        { id: "adult-cholecystitis",   name_ar: "التهاب المرارة",             name_en: "Cholecystitis",       pages: "31-43", count: 50   },
        { id: "adult-appendicitis",    name_ar: "التهاب الزائدة الدودية",     name_en: "Appendicitis",        pages: "44-52", count: 50  },
        { id: "adult-abscess-gangrene", name_ar: "الخراج والغرغرينا",          name_en: "Abscess & Gangrene",  pages: "53-67", count: 50 },
        { id: "adult-hernia",          name_ar: "الفتق",                      name_en: "Hernia",              pages: "68-78", count: 50 },
        { id: "adult-pneumonia",       name_ar: "الالتهاب الرئوي",            name_en: "Pneumonia",           pages: "79-93", count: 50 },
        { id: "adult-copd",            name_ar: "الانسداد الرئوي المزمن",     name_en: "COPD",                pages: "94-105", count: 50 },
        { id: "adult-hypertension",    name_ar: "ارتفاع ضغط الدم",            name_en: "Hypertension",        pages: "106-118", count: 50 },
        { id: "adult-heart-failure",   name_ar: "فشل القلب",                  name_en: "Heart failure",       pages: "119-128", count: 50 },
        { id: "adult-dvt",             name_ar: "التجلط الوريدي العميق",      name_en: "DVT",                 pages: "129-140", count: 50 },
        { id: "adult-anemia",          name_ar: "الأنيميا",                   name_en: "Anemia",              pages: "141-164", count: 50 },
        { id: "adult-diabetes",        name_ar: "مرض السكري",                 name_en: "Diabetes",            pages: "165-178", count: 50 },
        { id: "adult-thyroid",         name_ar: "اضطرابات الغدة الدرقية",     name_en: "Thyroid",             pages: "179-195", count: 50 },
        { id: "adult-hepatitis",       name_ar: "التهاب الكبد الوبائي",       name_en: "Hepatitis",           pages: "196-211", count: 50 },
        { id: "adult-cirrhosis",      name_ar: "تليف الكبد",                 name_en: "Liver cirrhosis",     pages: "212-223", count: 50 },
        { id: "adult-peptic-ulcer",    name_ar: "قرحة المعدة والاثني عشر",    name_en: "Peptic ulcer",        pages: "224-232", count: 50 },
        { id: "adult-oncology",        name_ar: "تمريض الأورام",              name_en: "Oncology",            pages: "233-250", count: 50 }
      ]
    }
  ]
};
