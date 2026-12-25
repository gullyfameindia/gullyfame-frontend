import type { LegalSection } from "./types";

// Same words as https://gullyfame.com/faqs (version of 24 December 2026).
// When the website text changes, copy it here again. FAQs published in the admin panel are shown instead of these.

export const FAQS_TITLE: string[] = [
  "GullyFame India – Frequently Asked Questions (FAQs)",
];

export const FAQS: LegalSection[] = [
  {
    number: "1",
    heading: "What is “GullyFame India” and how does it work?",
    body: [
      { t: "p", x: "“GullyFame India” is a mobile platform where users upload, watch, share and vote on short videos and take part in talent competitions. Creators post an entry, other users vote, and the leaderboard shows the results. Your use of the App is governed by our Terms of Service and Community Guidelines, and our Privacy Policy explains how we handle your personal data." },
    ],
  },
  {
    number: "2",
    heading: "Who can use this App?",
    body: [
      { t: "p", x: "The App is for people in India who are at least 18 years old. We may ask for proof of age, and we close accounts that belong to anyone under 18." },
    ],
  },
  {
    number: "3",
    heading: "What is required to register on GullyFame India?",
    body: [
      { t: "p", x: "You need a valid mobile number or email address and a password, and you must complete OTP verification. The information you give must be true, accurate, current and complete. Fake, automated or fraudulent accounts may be suspended or permanently closed." },
    ],
  },
  {
    number: "4",
    heading: "What are my legal responsibilities as a user?",
    body: [
      { t: "p", x: "You must use the App lawfully and follow Indian criminal, cyber, data protection and intellectual property laws. You must not:" },
      { t: "b", x: "Post content that is defamatory, obscene, hateful, pornographic, violent or illegal." },
      { t: "b", x: "Impersonate any person or organisation, or misrepresent your connection with them." },
      { t: "b", x: "Use the App to promote terrorism, child sexual abuse material (CSAM), self-harm, dangerous activities, gambling or any other activity that is unlawful under the Bharatiya Nyaya Sanhita, 2023 (BNS), the Information Technology Act, 2000 or any other Indian law." },
      { t: "p", x: "We may remove the content, suspend the account and report the matter to the authorities. The full list is in section 8 of the Terms of Service." },
    ],
  },
  {
    number: "5",
    heading: "What are the rules regarding AI-Generated Content, Deepfakes, and Synthetic Media?",
    body: [
      { t: "p", x: "GullyFame India values authenticity and transparency:" },
      { t: "b", x: "Do I have to label AI-generated content? Yes. If content is created, modified or enhanced using AI, deepfake technology, a synthetic voice or similar tools so that it looks or sounds real, turn on “Made with AI” on the post screen before you publish it. Everyone who watches the video then sees the label." },
      { t: "b", x: "Can I upload parodies, memes or satirical deepfakes? Only if they are clearly labelled, lawful and do not deceive or harm anyone. You must not use a real person’s face or voice without their consent." },
      { t: "b", x: "What is never allowed? AI-generated or manipulated content that deceives people, impersonates a real person without consent, defames anyone, spreads misinformation or shows anyone in sexual or intimate images." },
      { t: "b", x: "What happens if I break these rules? We may label, restrict or remove the content, and suspend or permanently close the account. Some of these acts are also offences under Indian law." },
      { t: "b", x: "How fast is harmful deepfake content removed? If content shows you nude, in a sexual act, or impersonates you, and you or someone on your behalf complains, we act within 2 hours. We act on court orders and valid government directions within 3 hours." },
      { t: "b", x: "How do I report an AI impersonation or deepfake of myself? Use the in-app “Report” button on the video, choose the closest reason, and write in the details that it is an AI impersonation or deepfake of you. For the fastest action, also email the Grievance Officer at admin@gullyfame.com." },
      { t: "b", x: "What if my video was removed by mistake? You can appeal once in the app from the Removed Reels screen before the date shown there. You can also complain to the Grievance Officer and then appeal to the Grievance Appellate Committee (GAC)." },
    ],
  },
  {
    number: "6",
    heading: "Are fake engagement, bot activities, or voting manipulation allowed?",
    body: [
      { t: "p", x: "No. You must not:" },
      { t: "b", x: "Use bots, automated software or third-party services to create fake votes, likes, views, shares or comments." },
      { t: "b", x: "Create several accounts to influence voting, competitions, rankings, referrals or rewards." },
      { t: "b", x: "Buy, sell or trade votes, or take part in organised vote manipulation." },
      { t: "p", x: "This can lead to disqualification, loss of the prize or reward, and account closure. You can dispute a decision through the Grievance Officer." },
    ],
  },
  {
    number: "7",
    heading: "Does it cost anything to join a competition, and who runs it?",
    body: [
      { t: "p", x: "Joining is free. You do not need to buy anything, deposit money or pay a fee to enter, vote or win. Competitions are contests of talent run by GullyFame India. They are not betting, gambling, a lottery or an online money game. The competition page shows the dates, prize and any special rules." },
      { t: "p", x: "Apple and Google are not sponsors of any competition or prize and are not involved in them in any way." },
    ],
  },
  {
    number: "8",
    heading: "What are GFI coins, and can I buy them?",
    body: [
      { t: "p", x: "GFI coins are used only inside the App. You earn them from competition prizes, tips and referral rewards, and you can use them to tip creators or withdraw them as money. They are not legal tender, a cryptocurrency or a bank deposit." },
      { t: "p", x: "Coins cannot be bought at present. Tips are optional, do not buy votes or any other benefit, and normally cannot be taken back once sent." },
    ],
  },
  {
    number: "9",
    heading: "How do I withdraw my coins as money?",
    body: [
      { t: "b", x: "Open the Withdraw screen from your wallet. It shows how many earned coins you can withdraw, their value in rupees, and the current minimum and monthly limits." },
      { t: "b", x: "Complete identity verification (KYC). The payout name must match your KYC document." },
      { t: "b", x: "Give your UPI ID or bank account details and confirm. You can have one open request at a time." },
      { t: "b", x: "Our team reviews the request and usually pays within 24 to 48 hours. If you cancel a pending request, or we reject it, your coins are returned to your wallet." },
      { t: "b", x: "Tax (TDS) is taken off where the law requires it. The App shows the amount before you confirm." },
      { t: "p", x: "If something goes wrong with a withdrawal, email admin@gullyfame.com with your username and the date of the request." },
    ],
  },
  {
    number: "10",
    heading: "Can the App be used for commercial, sponsored, or promotional activities?",
    body: [
      { t: "p", x: "Only within these limits:" },
      { t: "b", x: "Sponsored content: If you are paid or receive any benefit for a post, label it clearly, for example as “Ad”, “Sponsored” or “Paid partnership”, and follow Indian consumer protection law and the Advertising Standards Council of India (ASCI) Code." },
      { t: "b", x: "Not allowed: Unauthorised selling, spam, phishing, malware, fake reviews, misleading claims, and advertising of prohibited goods or services, including betting and online money games." },
      { t: "p", x: "We may remove promotional content or block accounts that break these rules." },
    ],
  },
  {
    number: "11",
    heading: "What are my Intellectual Property (IP) rights over the content I post?",
    body: [
      { t: "b", x: "You own your content. You keep the ownership and copyright of the original content that you create and upload." },
      { t: "b", x: "You give us a licence. You allow GullyFame to host, show, adapt, distribute and promote your content, free of charge and worldwide, to operate, improve and market the Platform. This normally ends when you delete the content or your account. The full licence and its exceptions are in section 5 of the Terms of Service." },
      { t: "b", x: "You need permission for everything in it. You must have the rights to all music, images and other material in your content, and the consent of the people in it." },
    ],
  },
  {
    number: "12",
    heading: "How is user-generated content regulated and moderated?",
    body: [
      { t: "p", x: "GullyFame India is an intermediary under Indian law. The App refuses captions, comments and names that contain blocked words, and we may check videos automatically. Our team does not look at every item before it is posted. It reviews content that is reported to us or that we find ourselves, using our Community Guidelines and the law. We may label, restrict or remove content that breaks the rules and report illegal acts to the authorities." },
    ],
  },
  {
    number: "13",
    heading: "How is my personal data processed under the Digital Personal Data Protection Act, 2023 (DPDP)?",
    body: [
      { t: "p", x: "We process personal data in accordance with applicable Indian law, including the DPDP Act and its rules as they come into force." },
      { t: "b", x: "Data collected: Account and profile details, your videos, comments and messages, activity in the App, device and crash information, approximate location if you allow it, and KYC and payout details if you verify your identity or withdraw coins." },
      { t: "b", x: "Purposes: Running the App and competitions, verifying accounts, paying withdrawals, safety, fixing errors and meeting legal duties." },
      { t: "b", x: "Sharing: Only with other users as part of the App, service providers who work for us, and authorities where the law requires or permits it. We do not sell personal data. If you use the automatic caption tool, that video is sent to OpenAI to create the captions, but only after you allow it. If we check a video automatically, a few pictures from it are sent to Amazon Web Services." },
      { t: "b", x: "Your rights: You can access, correct or delete your personal data, withdraw consent, nominate another person and make a complaint. Use the App settings or email admin@gullyfame.com. Details are in our Privacy Policy." },
    ],
  },
  {
    number: "14",
    heading: "How can I delete my account and data?",
    body: [
      { t: "p", x: "In the App, tap your profile picture and go to Settings & Help > Delete Account. If you cannot use the App, follow the steps at gullyfame.com/delete-account. Deletion cannot be undone, and coins left in your wallet are lost, so withdraw any coins that you can first. The law requires us to keep your registration details for 180 days, and some records, such as tax and withdrawal records, for longer. Our Privacy Policy explains what is deleted and what is kept." },
    ],
  },
  {
    number: "15",
    heading: "How is my privacy and account security protected?",
    body: [
      { t: "p", x: "We use reasonable technical and organisational measures to protect your data against unauthorised access, disclosure, alteration or destruction. If a personal data breach occurs, we will notify affected users and the authorities as the law requires. Keep your password private and never share an OTP. If you suspect that someone has used your account, tell us immediately at admin@gullyfame.com." },
    ],
  },
  {
    number: "16",
    heading: "How can I report abusive, unlawful, or offensive content or IP Infringement on the App?",
    body: [
      { t: "p", x: "Use the in-app “Report” button on videos, comments, chats and profiles. You can also block a user. To report a copyright problem, email the Grievance Officer at admin@gullyfame.com. We may remove the content, suspend the account or inform the authorities." },
    ],
  },
  {
    number: "17",
    heading: "What is the Grievance-Redressal Mechanism and response timeline?",
    body: [
      { t: "p", x: "Our Grievance Officer is Dhruv Kathuria (admin@gullyfame.com, +91 98212 34605). You can complain about content, privacy, your account, a competition, coins or a withdrawal." },
      { t: "b", x: "We acknowledge every complaint within 24 hours." },
      { t: "b", x: "We aim to resolve it within 72 hours, and in any case within 7 days." },
      { t: "b", x: "Complaints asking us to remove prohibited content are resolved within 36 hours, where the IT Rules require it." },
      { t: "b", x: "The faster limits for intimate or impersonating content are given in question 5." },
      { t: "p", x: "If you are not satisfied with the decision, you can appeal to the Grievance Appellate Committee at gac.gov.in within 30 days of receiving it." },
    ],
  },
  {
    number: "18",
    heading: "How are Legal Disputes Resolved?",
    body: [
      { t: "p", x: "The laws of India apply. We first try to settle a dispute by discussion. Otherwise, the courts at New Delhi have exclusive jurisdiction. This does not stop you from going to a consumer commission or any other authority that the law allows you to approach." },
    ],
  },
  {
    number: "19",
    heading: "Are there any disclaimers or limitations of liability?",
    body: [
      { t: "p", x: "The App is provided on an “as is” and “as available” basis to the extent permitted by Indian law. Nothing in the Terms or these FAQs removes a consumer right or a liability that cannot lawfully be excluded. Details are in sections 19 and 20 of the Terms of Service." },
    ],
  },
  {
    number: "20",
    heading: "Can the Company modify these FAQs or the App’s rules?",
    body: [
      { t: "p", x: "Yes. We may update these FAQs, the Terms of Service, the Community Guidelines and the Privacy Policy. We will tell you about important changes in the App, by email or by notification before they take effect, and we will ask for your consent again where the law requires it. If these FAQs and the Terms of Service or Privacy Policy differ, the Terms of Service or Privacy Policy apply." },
    ],
  },
];
