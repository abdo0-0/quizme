/* Quizme · catalogue of subjects and lectures.
   `pages` is the lecture's page range in the book; `count` is how many
   questions its file holds. The app fills both from the question file when it
   loads, so a blank or stale value is never shown to anyone. */

window.QBANK_INDEX = {
  "subjects": [
    {
      "id": "adult-nursing",
      "name_ar": "تمريض البالغين",
      "name_en": "Adult Nursing",
      "available": true,
      "lectures": [
        {
          "id": "adult-preoperative",
          "name_ar": "التمريض قبل الجراحة",
          "name_en": "Preoperative",
          "pages": "2-30",
          "count": 50
        },
        {
          "id": "adult-cholecystitis",
          "name_ar": "التهاب المرارة",
          "name_en": "Cholecystitis",
          "pages": "31-43",
          "count": 50
        },
        {
          "id": "adult-appendicitis",
          "name_ar": "التهاب الزائدة الدودية",
          "name_en": "Appendicitis",
          "pages": "44-52",
          "count": 50
        },
        {
          "id": "adult-abscess-gangrene",
          "name_ar": "الخراج والغرغرينا",
          "name_en": "Abscess & Gangrene",
          "pages": "53-67",
          "count": 50
        },
        {
          "id": "adult-hernia",
          "name_ar": "الفتق",
          "name_en": "Hernia",
          "pages": "68-78",
          "count": 50
        },
        {
          "id": "adult-pneumonia",
          "name_ar": "الالتهاب الرئوي",
          "name_en": "Pneumonia",
          "pages": "79-93",
          "count": 50
        },
        {
          "id": "adult-copd",
          "name_ar": "الانسداد الرئوي المزمن",
          "name_en": "COPD",
          "pages": "94-105",
          "count": 50
        },
        {
          "id": "adult-hypertension",
          "name_ar": "ارتفاع ضغط الدم",
          "name_en": "Hypertension",
          "pages": "106-118",
          "count": 50
        },
        {
          "id": "adult-heart-failure",
          "name_ar": "فشل القلب",
          "name_en": "Heart failure",
          "pages": "119-128",
          "count": 50
        },
        {
          "id": "adult-dvt",
          "name_ar": "التجلط الوريدي العميق",
          "name_en": "DVT",
          "pages": "129-140",
          "count": 50
        },
        {
          "id": "adult-anemia",
          "name_ar": "الأنيميا",
          "name_en": "Anemia",
          "pages": "141-164",
          "count": 50
        },
        {
          "id": "adult-diabetes",
          "name_ar": "مرض السكري",
          "name_en": "Diabetes",
          "pages": "165-178",
          "count": 50
        },
        {
          "id": "adult-thyroid",
          "name_ar": "اضطرابات الغدة الدرقية",
          "name_en": "Thyroid",
          "pages": "179-195",
          "count": 50
        },
        {
          "id": "adult-hepatitis",
          "name_ar": "التهاب الكبد الوبائي",
          "name_en": "Hepatitis",
          "pages": "196-211",
          "count": 50
        },
        {
          "id": "adult-cirrhosis",
          "name_ar": "تليف الكبد",
          "name_en": "Liver cirrhosis",
          "pages": "212-223",
          "count": 50
        },
        {
          "id": "adult-peptic-ulcer",
          "name_ar": "قرحة المعدة والاثني عشر",
          "name_en": "Peptic ulcer",
          "pages": "224-232",
          "count": 50
        },
        {
          "id": "adult-oncology",
          "name_ar": "تمريض الأورام",
          "name_en": "Oncology",
          "pages": "233-250",
          "count": 50
        },
        {
          "id": "adult-nursing-bank",
          "name_ar": "بنك شامل · المنهج كله",
          "name_en": "Comprehensive bank · whole book",
          "pages": "2-250",
          "count": 646
        }
      ]
    },
    {
      "id": "pathology",
      "name_ar": "الباثولوجي",
      "name_en": "Pathology",
      "available": true,
      "lectures": [
        {
          "id": "path-inflammation",
          "name_ar": "الالتهاب",
          "name_en": "Inflammation",
          "pages": "1-10",
          "count": 71
        },
        {
          "id": "path-repair",
          "name_ar": "الإصلاح",
          "name_en": "Repair",
          "pages": "11-18",
          "count": 50
        },
        {
          "id": "path-cell-injury",
          "name_ar": "إصابة الخلية والتكيّفات",
          "name_en": "Cell injury & adaptation",
          "pages": "19-23",
          "count": 48
        },
        {
          "id": "path-neoplasia",
          "name_ar": "الأورام",
          "name_en": "Neoplasia",
          "pages": "24-35",
          "count": 87
        },
        {
          "id": "path-circulatory",
          "name_ar": "اضطرابات الدورة الدموية",
          "name_en": "Circulatory disturbances",
          "pages": "36-46",
          "count": 61
        },
        {
          "id": "path-bacterial",
          "name_ar": "العدوى البكتيرية",
          "name_en": "Bacterial infection",
          "pages": "47-53",
          "count": 46
        },
        {
          "id": "path-granuloma-tb",
          "name_ar": "الالتهاب الحبيبي والسل",
          "name_en": "Granuloma & TB",
          "pages": "54-60",
          "count": 58
        },
        {
          "id": "path-bilharziasis",
          "name_ar": "البلهارسيا",
          "name_en": "Bilharziasis",
          "pages": "61-69",
          "count": 60
        },
        {
          "id": "pathology-bank",
          "name_ar": "بنك شامل · المنهج كله",
          "name_en": "Comprehensive bank · whole book",
          "pages": "1-69",
          "count": 481
        }
      ]
    },
    {
      "id": "internal-medicine",
      "name_ar": "تمريض الباطنة",
      "name_en": "Internal Medicine",
      "available": true,
      "lectures": [
        {
          "id": "med-rheumatic-fever",
          "name_ar": "الحمى الروماتيزمية",
          "name_en": "Acute rheumatic fever",
          "pages": "3-9",
          "count": 31
        },
        {
          "id": "med-infective-endocarditis",
          "name_ar": "التهاب الشغاف الجرثومي",
          "name_en": "Infective endocarditis",
          "pages": "10-16",
          "count": 32
        },
        {
          "id": "med-heart-failure",
          "name_ar": "فشل القلب",
          "name_en": "Heart failure",
          "pages": "17-23",
          "count": 31
        },
        {
          "id": "med-ischemic-heart-disease",
          "name_ar": "أمراض القلب الإقفارية",
          "name_en": "Ischemic heart disease",
          "pages": "24-35",
          "count": 42
        },
        {
          "id": "med-hypertension",
          "name_ar": "ارتفاع ضغط الدم",
          "name_en": "Systemic hypertension",
          "pages": "36-44",
          "count": 37
        },
        {
          "id": "med-urinalysis-proteinuria",
          "name_ar": "تحليل البول والبروتينية",
          "name_en": "Urinalysis & proteinuria",
          "pages": "46-50",
          "count": 24
        },
        {
          "id": "med-acute-kidney-injury",
          "name_ar": "الفشل الكلوي الحاد",
          "name_en": "Acute kidney injury",
          "pages": "50-51",
          "count": 19
        },
        {
          "id": "med-chronic-kidney-disease",
          "name_ar": "الفشل الكلوي المزمن",
          "name_en": "Chronic kidney disease",
          "pages": "52-53",
          "count": 21
        },
        {
          "id": "med-pneumonia",
          "name_ar": "الالتهاب الرئوي",
          "name_en": "Pneumonia",
          "pages": "55-57",
          "count": 22
        },
        {
          "id": "med-asthma",
          "name_ar": "الربو الشعبي",
          "name_en": "Bronchial asthma",
          "pages": "57-59",
          "count": 22
        },
        {
          "id": "med-copd",
          "name_ar": "الانسداد الرئوي المزمن",
          "name_en": "COPD",
          "pages": "59-60",
          "count": 14
        },
        {
          "id": "med-rheumatology",
          "name_ar": "الروماتيزم: الروماتويد والنقرس والذئبة",
          "name_en": "Rheumatology",
          "pages": "61-65",
          "count": 30
        },
        {
          "id": "med-cns-infections",
          "name_ar": "عدوى الجهاز العصبي المركزي",
          "name_en": "CNS infections",
          "pages": "66-70",
          "count": 24
        },
        {
          "id": "med-tuberculosis",
          "name_ar": "الدرن",
          "name_en": "Tuberculosis",
          "pages": "70-74",
          "count": 23
        },
        {
          "id": "med-typhoid-brucellosis",
          "name_ar": "التيفويد والبروسيلا",
          "name_en": "Typhoid & brucellosis",
          "pages": "75-79",
          "count": 17
        },
        {
          "id": "med-diabetes",
          "name_ar": "مرض السكري",
          "name_en": "Diabetes mellitus",
          "pages": "80-88",
          "count": 32
        },
        {
          "id": "med-thyroid",
          "name_ar": "اضطرابات الغدة الدرقية",
          "name_en": "Thyroid disorders",
          "pages": "88-93",
          "count": 22
        },
        {
          "id": "med-lipid-disorders",
          "name_ar": "اضطرابات الدهون",
          "name_en": "Lipid disorders",
          "pages": "93-96",
          "count": 17
        },
        {
          "id": "med-hepatitis",
          "name_ar": "التهاب الكبد الوبائي",
          "name_en": "Hepatitis",
          "pages": "97-109",
          "count": 32
        },
        {
          "id": "med-cirrhosis-portal-hypertension",
          "name_ar": "تليف الكبد وارتفاع الضغط البابي",
          "name_en": "Cirrhosis & portal hypertension",
          "pages": "110-129",
          "count": 33
        },
        {
          "id": "med-diarrhea",
          "name_ar": "الإسهال",
          "name_en": "Diarrhoea",
          "pages": "129-132",
          "count": 16
        },
        {
          "id": "med-anemia",
          "name_ar": "الأنيميا",
          "name_en": "Anemia",
          "pages": "134-141",
          "count": 26
        },
        {
          "id": "med-blood-transfusion",
          "name_ar": "نقل الدم",
          "name_en": "Blood transfusion",
          "pages": "141-148",
          "count": 25
        },
        {
          "id": "med-hemostatic-disorders",
          "name_ar": "اضطرابات التخثر والنزيف",
          "name_en": "Hemostatic disorders",
          "pages": "149-153",
          "count": 28
        },
        {
          "id": "internal-medicine-bank",
          "name_ar": "بنك شامل · المنهج كله",
          "name_en": "Comprehensive bank · whole book",
          "pages": "2-153",
          "count": 620
        }
      ]
    }
  ]
};
