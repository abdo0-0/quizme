/* Quizme · lecture summaries.
   One entry per lecture PDF, plus an optional whole-subject summary.
   `file` is the path inside the public summaries bucket; the app turns it
   into a link. Add a line here when a summary is uploaded and it appears on
   that subject's page under "Lecture summaries". */

window.QBANK_SUMMARIES = {
  "adult-nursing": {
    "lectures": [
      { "n": "01", "title": "Perioperative Nursing Care", "pages": "1-30", "file": "adult-nursing/01-perioperative-care.pdf" },
      { "n": "02", "title": "Cholecystitis and Cholecystectomy", "pages": "31-43", "file": "adult-nursing/02-cholecystitis.pdf" },
      { "n": "03", "title": "Appendicitis", "pages": "44-52", "file": "adult-nursing/03-appendicitis.pdf" },
      { "n": "04", "title": "Abscess and Gangrene", "pages": "53-67", "file": "adult-nursing/04-abscess-gangrene.pdf" },
      { "n": "05", "title": "Hernia", "pages": "68-78", "file": "adult-nursing/05-hernia.pdf" },
      { "n": "06", "title": "Pneumonia", "pages": "79-93", "file": "adult-nursing/06-pneumonia.pdf" },
      { "n": "07", "title": "COPD", "pages": "94-105", "file": "adult-nursing/07-copd.pdf" },
      { "n": "08", "title": "Hypertension", "pages": "106-118", "file": "adult-nursing/08-hypertension.pdf" },
      { "n": "09", "title": "Heart Failure", "pages": "119-128", "file": "adult-nursing/09-heart-failure.pdf" },
      { "n": "10", "title": "Deep Vein Thrombosis", "pages": "129-139", "file": "adult-nursing/10-dvt.pdf" },
      { "n": "11", "title": "Anemia", "pages": "141-164", "file": "adult-nursing/11-anemia.pdf" },
      { "n": "12", "title": "Diabetes Mellitus", "pages": "165-178", "file": "adult-nursing/12-diabetes.pdf" },
      { "n": "13", "title": "Thyroid Disorders", "pages": "179-195", "file": "adult-nursing/13-thyroid.pdf" },
      { "n": "14", "title": "Hepatitis", "pages": "196-211", "file": "adult-nursing/14-hepatitis.pdf" },
      { "n": "15", "title": "Liver Cirrhosis", "pages": "212-223", "file": "adult-nursing/15-cirrhosis.pdf" },
      { "n": "16", "title": "Peptic Ulcer Disease", "pages": "224-232", "file": "adult-nursing/16-peptic-ulcer.pdf" },
      { "n": "17", "title": "Oncology Nursing", "pages": "233-250", "file": "adult-nursing/17-oncology.pdf" }
    ],
    "subject": { "title": "Adult Nursing: the whole subject", "file": "adult-nursing/00-whole-subject.pdf" },
    "extras": [
      { "title": "Essay question bank: every lecture, with model answers", "meta": "60 pages \u00b7 the written parts of the exam", "file": "adult-nursing/18-essay-question-bank.pdf" }
    ]
  },
  "cognitive": {
    "lectures": [
      { "n": "01", "title": "Introduction to Cognitive Skills", "pages": "6-11", "file": "cognitive/01-introduction.pdf" },
      { "n": "02", "title": "Memory and Information Processing", "pages": "12-26", "file": "cognitive/02-memory.pdf" },
      { "n": "03", "title": "Attention", "pages": "27-73", "file": "cognitive/03-attention.pdf" },
      { "n": "04", "title": "Categorization", "pages": "75-83", "file": "cognitive/04-categorization.pdf" },
      { "n": "05", "title": "Flexibility", "pages": "85-90", "file": "cognitive/05-flexibility.pdf" },
      { "n": "06", "title": "Reasoning", "pages": "92-100", "file": "cognitive/06-reasoning.pdf" },
      { "n": "07", "title": "Problem Solving", "pages": "102-107", "file": "cognitive/07-problem-solving.pdf" },
      { "n": "08", "title": "Critical Thinking", "pages": "110-120", "file": "cognitive/08-critical-thinking.pdf" },
      { "n": "09", "title": "Abstract Thinking", "pages": "122-132", "file": "cognitive/09-abstract-thinking.pdf" }
    ],
    "subject": { "title": "Cognitive Skills: the whole subject", "file": "cognitive/00-whole-subject.pdf" },
    "extras": [
      { "title": "Essay question bank: complete, scientific term, list", "meta": "22 pages \u00b7 112 questions \u00b7 the written paper", "file": "cognitive/10-essay-paper.pdf" },
      { "title": "Measuring tools and brain areas", "meta": "5 pages \u00b7 13 tools \u00b7 17 brain regions", "file": "cognitive/11-tools-and-brain-areas.pdf" },
      { "title": "Definitions: every term the book defines", "meta": "6 pages \u00b7 109 definitions", "file": "cognitive/12-definitions.pdf" }
    ]
  },
  "nutrition": {
    "lectures": [
      { "n": "01", "title": "Introduction", "pages": "1-2", "file": "nutrition/01-introduction.pdf" },
      { "n": "02", "title": "Energy", "pages": "3-5", "file": "nutrition/02-energy.pdf" },
      { "n": "03", "title": "Macronutrients", "pages": "6-17", "file": "nutrition/03-macronutrients.pdf" },
      { "n": "04", "title": "Micronutrients", "pages": "18-36", "file": "nutrition/04-micronutrients.pdf" },
      { "n": "05", "title": "Feeding of Vulnerable Groups", "pages": "37-45", "file": "nutrition/05-feeding-vulnerable-groups.pdf" },
      { "n": "06", "title": "Malnutrition", "pages": "46-54", "file": "nutrition/06-malnutrition.pdf" },
      { "n": "07", "title": "Obesity", "pages": "55-57", "file": "nutrition/07-obesity.pdf" },
      { "n": "08", "title": "Assessment of Nutritional Status", "pages": "58-64", "file": "nutrition/08-assessment.pdf" },
      { "n": "09", "title": "Enteral and Parenteral Nutrition", "pages": "65-67", "file": "nutrition/09-enteral-parenteral.pdf" },
      { "n": "10", "title": "Dietetics", "pages": "68-82", "file": "nutrition/10-dietetics.pdf" }
    ],
    "subject": { "title": "Applied Nutrition: the whole subject", "file": "nutrition/00-whole-subject.pdf" }
  },
  "communication": {
    "lectures": [
      { "n": "01", "title": "Health Communication", "pages": "1-10", "file": "communication/01-health-communication.pdf" },
      { "n": "02", "title": "Tele-health", "pages": "20-25", "file": "communication/03-tele-health.pdf" },
      { "n": "03", "title": "Health Team", "pages": "46-52", "file": "communication/06-health-team.pdf" },
      { "n": "04", "title": "Self-Awareness", "pages": "74-78", "file": "communication/10-self-awareness.pdf" },
      { "n": "05", "title": "Loss and Grief", "pages": "80-84", "file": "communication/11-loss-and-grief.pdf" },
      { "n": "06", "title": "Counseling", "pages": "86-92", "file": "communication/12-counseling.pdf" },
      { "n": "07", "title": "Stress and Stress Management", "pages": "104-108", "file": "communication/14-stress-and-stress-management.pdf" }
    ],
    "subject": { "title": "Communication Skills: the whole subject", "file": "communication/00-whole-subject.pdf" }
  },
  "internal-medicine": {
    "lectures": [
      { "n": "01", "title": "Systemic Hypertension", "pages": "36-44", "file": "internal-medicine/01-systemic-hypertension.pdf" },
      { "n": "02", "title": "Pneumonia", "pages": "55-57", "file": "internal-medicine/02-pneumonia.pdf" },
      { "n": "03", "title": "Bronchial Asthma", "pages": "57-59", "file": "internal-medicine/03-bronchial-asthma.pdf" },
      { "n": "04", "title": "Rheumatoid Arthritis", "pages": "62-63", "file": "internal-medicine/04-rheumatoid-arthritis.pdf" },
      { "n": "05", "title": "Gout", "pages": "63-64", "file": "internal-medicine/05-gout.pdf" },
      { "n": "06", "title": "Systemic Lupus Erythematosus", "pages": "64-65", "file": "internal-medicine/06-systemic-lupus-erythematosus.pdf" },
      { "n": "07", "title": "CNS Infections", "pages": "66-70", "file": "internal-medicine/07-cns-infections.pdf" },
      { "n": "08", "title": "Tuberculosis", "pages": "70-74", "file": "internal-medicine/08-tuberculosis.pdf" },
      { "n": "09", "title": "Typhoid Fever", "pages": "75-77", "file": "internal-medicine/09-typhoid-fever.pdf" },
      { "n": "10", "title": "Brucellosis", "pages": "78-79", "file": "internal-medicine/10-brucellosis.pdf" },
      { "n": "11", "title": "Diabetes Mellitus", "pages": "80-88", "file": "internal-medicine/11-diabetes-mellitus.pdf" },
      { "n": "12", "title": "Thyroid Disorders", "pages": "89-93", "file": "internal-medicine/12-thyroid-disorders.pdf" },
      { "n": "13", "title": "Lipid Disorders", "pages": "93-96", "file": "internal-medicine/13-lipid-disorders.pdf" },
      { "n": "14", "title": "Hepatitis", "pages": "97-101", "file": "internal-medicine/14-hepatitis.pdf" },
      { "n": "15", "title": "Hepatitis: Features and Diagnosis", "pages": "102-106", "file": "internal-medicine/15-hepatitis-features-and-diagnosis.pdf" },
      { "n": "16", "title": "Hepatitis: Prevention and Treatment", "pages": "106-110", "file": "internal-medicine/16-hepatitis-prevention-and-treatment.pdf" },
      { "n": "17", "title": "Liver Cirrhosis", "pages": "110-118", "file": "internal-medicine/17-liver-cirrhosis.pdf" },
      { "n": "18", "title": "Portal Hypertension", "pages": "118-130", "file": "internal-medicine/18-portal-hypertension.pdf" },
      { "n": "19", "title": "Diarrhoea", "pages": "129-133", "file": "internal-medicine/19-diarrhoea.pdf" },
      { "n": "20", "title": "Anaemia", "pages": "135-141", "file": "internal-medicine/20-anaemia.pdf" },
      { "n": "21", "title": "Blood Transfusion", "pages": "142-148", "file": "internal-medicine/21-blood-transfusion.pdf" },
      { "n": "22", "title": "Disorders of Haemostasis", "pages": "149-153", "file": "internal-medicine/22-disorders-of-haemostasis.pdf" }
    ],
    "subject": { "title": "Internal Medicine: the whole subject", "file": "internal-medicine/00-whole-subject.pdf" }
  },
  "pathology": {
    "lectures": [
      { "n": "01", "title": "Inflammation", "pages": "1-10", "file": "pathology/01-inflammation.pdf" },
      { "n": "02", "title": "Repair and Wound Healing", "pages": "11-18", "file": "pathology/02-repair.pdf" },
      { "n": "03", "title": "Cell Injury and Cellular Adaptation", "pages": "19-23", "file": "pathology/03-cell-injury-and-cellular-adaptation.pdf" },
      { "n": "04", "title": "Neoplasia and Carcinogenesis", "pages": "24-35", "file": "pathology/04-neoplasia-and-carcinogenesis.pdf" },
      { "n": "05", "title": "Circulatory System Disturbances", "pages": "36-46", "file": "pathology/05-circulatory-system-disturbances.pdf" },
      { "n": "06", "title": "Bacterial Infection", "pages": "47-53", "file": "pathology/06-bacterial-infection.pdf" },
      { "n": "07", "title": "Granulomatous Inflammation and Tuberculosis", "pages": "54-60", "file": "pathology/07-granulomatous-inflammation-and-tuberculosis.pdf" },
      { "n": "08", "title": "Bilharziasis", "pages": "61-69", "file": "pathology/08-bilharziasis.pdf" }
    ],
    "subject": { "title": "Pathology: the whole subject", "file": "pathology/00-whole-subject.pdf" }
  },
  "english": {
    "extras": [
      { "title": "Revision pack: the whole paper", "meta": "16 pages \u00b7 grammar, terminology, the three passages, the email", "file": "english/00-revision-pack.pdf" }
    ]
  }
};
