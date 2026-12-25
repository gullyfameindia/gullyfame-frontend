import type { LegalSection } from "./types";

// Same words as https://gullyfame.com/privacy (version of 24 December 2026).
// When the website text changes, copy it here again. Text set in the admin panel is shown instead of this.

export const PRIVACY_POLICY_TITLE: string[] = [
  "PRIVACY POLICY - GULLYFAME INDIA",
  "Effective Date: 3 September 2026 · Last Updated: 24 December 2026 · Version: 1.3",
];

export const PRIVACY_POLICY: LegalSection[] = [
  {
    number: "1",
    heading: "INTRODUCTION",
    body: [
      { t: "p", x: "GULLY FAME INDIA PRIVATE LIMITED (“GullyFame India”, “GullyFame”, “we”, “us”, “our” or the “Company”) operates the GullyFame India mobile application, listed in app stores as Gully Fame, the gullyfame.com website and related services (together, the “Platform”). We decide why and how your personal data is processed, and we are the Data Fiduciary for it." },
      { t: "p", x: "We handle personal data in accordance with applicable Indian law, including the Digital Personal Data Protection Act, 2023 (“DPDP Act”) and the Digital Personal Data Protection Rules, 2025, as and when their provisions come into force, the Information Technology Act, 2000 (“IT Act”) and the rules made under it." },
      { t: "p", x: "This Privacy Policy (“Policy”) explains what personal data we collect, why we collect it, how we use and share it, how long we keep it, the choices and rights you have, and how you can contact us." },
    ],
  },
  {
    number: "2",
    heading: "SCOPE",
    body: [
      { t: "p", x: "This Policy applies to personal data processed through the Platform, including the mobile application, this website, competitions, coins, withdrawals and support. Where a feature has a separate privacy notice, that notice applies together with this Policy." },
      { t: "p", x: "The Platform is only for people aged 18 or older, and we do not knowingly collect personal data from anyone under 18. If you believe that a person under 18 has an account, please contact us using the details in section 19 so that we can review and remove it." },
      { t: "p", x: "This website has no user accounts or sign-up forms and does not use cookies, advertising trackers or analytics trackers. Our hosting provider may keep standard server logs, such as IP address and pages requested, to deliver and secure the website." },
    ],
  },
  {
    number: "3",
    heading: "DEFINITIONS",
    body: [
      { t: "p", x: "For the purposes of this Policy:" },
      { t: "b", x: "“Personal Data” means data about an identifiable individual, as defined by applicable law." },
      { t: "b", x: "“Data Principal” means the individual to whom the personal data relates. This is you." },
      { t: "b", x: "“Consent” means a free, specific, informed, unconditional and unambiguous indication of your wishes, given by a clear affirmative action." },
      { t: "b", x: "“User Content” means the videos you post, including any music, sounds, effects, stickers, text or images you add to them, and your captions, comments, chat messages and other material submitted through the Platform." },
    ],
  },
  {
    number: "4",
    heading: "INFORMATION WE COLLECT",
    body: [
      { t: "p", x: "We collect only the information reasonably necessary for the purposes described in this Policy." },
    ],
  },
  {
    number: "4.1",
    heading: "Information You Provide",
    body: [
      { t: "b", x: "Account and profile data: first and last name, username, mobile number, email address, password (stored only in hashed form), date of birth, gender, profile photograph, your role (participant or fan) and any talent categories you choose." },
      { t: "b", x: "Google sign-in data: if sign-in with Google is available and you use it, your Google account identifier, name and email address. We do not receive your Google password." },
      { t: "b", x: "User Content: videos that you record or upload, including their audio, and captions, comments, replies and chat messages." },
      { t: "b", x: "Activity: votes, likes, saves, follows, profile views, competitions joined and results, referral codes used, reports and appeals you submit, and accounts you block." },
      { t: "b", x: "Wallet data: your coin balance and the history of prizes, tips sent and received, referral rewards and withdrawals." },
      { t: "b", x: "Payout data: if you ask for a withdrawal, the account holder’s name and either your UPI ID or your bank account number and IFSC. We may also ask for your PAN if tax law requires it." },
      { t: "b", x: "KYC data: if you verify your identity, the type of document you choose (Aadhaar card, PAN card, passport, driving licence or other), photos of that document and a selfie used to match you to it." },
      { t: "b", x: "Communications: messages, complaints and requests that you send to us." },
    ],
  },
  {
    number: "4.2",
    heading: "Sensitive/High-Risk Information",
    body: [
      { t: "p", x: "We treat passwords, payout details, KYC document photos and selfies as sensitive information. KYC photos are stored privately, are checked by our authorised staff, and are used only to verify your identity and your eligibility for payouts. They are never shown to other users." },
      { t: "p", x: "Giving an Aadhaar card is voluntary; you can use another document instead. If you choose Aadhaar, please upload a masked Aadhaar that shows only the last four digits." },
      { t: "p", x: "We do not use face recognition, fingerprint login or any other automated biometric identification, and we do not create or store biometric templates. A selfie is compared with your document by a person." },
    ],
  },
  {
    number: "4.3",
    heading: "Information Collected Automatically",
    body: [
      { t: "b", x: "Device and technical data: device type and model, operating-system version, app version, push-notification token, IP address, and logs, crash reports and performance information with their time." },
      { t: "b", x: "Location: only if you allow it, the app uses your approximate location to suggest a place when you add a location to your post. The map service built into your phone (from Apple or Google) turns your position into a place name. If you add a place, we save only its name with your post and show it on the video. The app does not ask for your exact location, and we do not collect location in the background or show your coordinates to other users. You can refuse location access and still use the Platform." },
    ],
  },
  {
    number: "4.4",
    heading: "Device Permissions",
    body: [
      { t: "p", x: "The app asks for these permissions when you use the related feature:" },
      { t: "b", x: "Camera: to record videos and take your profile photo and KYC photos." },
      { t: "b", x: "Microphone: to record sound for your videos and voiceovers." },
      { t: "b", x: "Photos and media: to use the items you pick and to save your videos to your device." },
      { t: "b", x: "Motion sensors (iPhone): to keep the camera steady and correctly turned while you record." },
      { t: "b", x: "Notifications: to send you alerts." },
      { t: "b", x: "Location: as described in section 4.3." },
      { t: "p", x: "You can change these permissions at any time in your device settings. The app does not read your contacts, call logs or SMS messages." },
    ],
  },
  {
    number: "4.5",
    heading: "Information From Third Parties",
    body: [
      { t: "p", x: "We may receive information from Google when you use its sign-in, from other users when they report you or enter your referral code, and from a payment provider about the status of a payment. We do not buy personal data from data brokers." },
    ],
  },
  {
    number: "5",
    heading: "PURPOSES OF PROCESSING",
    body: [
      { t: "p", x: "We process personal data for these purposes:" },
      { t: "b", x: "Account: to create and manage your account, check that you are 18 or older, send one-time passwords (OTPs) and help you recover your account. We use account, profile and device data." },
      { t: "b", x: "Running the Platform: to show videos, comments, chats, profiles, search and feeds. We use User Content, activity and profile data." },
      { t: "b", x: "Place names: to suggest a place when you add a location to your post. We use your approximate location, if you allow it." },
      { t: "b", x: "Competitions: to run voting, leaderboards, results and prizes. We use account, content, voting and wallet data." },
      { t: "b", x: "Coins, tips, referrals and withdrawals: to keep your wallet, verify your identity, pay you and meet tax and accounting duties. We use wallet, payout and KYC data." },
      { t: "b", x: "Automatic captions: to turn speech in your video into text when you use that tool. We use the video you select." },
      { t: "b", x: "Notifications and support: to send service, security and activity alerts and to answer you. We use contact data and your push-notification token." },
      { t: "b", x: "Safety: to detect fraud, fake accounts, vote manipulation and abuse, to moderate content, including with the automatic checks described in section 11, and to handle complaints. We use account, activity, device and content data." },
      { t: "b", x: "Fixing and improving the Platform: to find and repair crashes and errors. We use technical data." },
      { t: "b", x: "Legal duties: to comply with the law, court orders and lawful government requests, and to handle disputes. We use the data needed for each case." },
      { t: "p", x: "We will send promotional messages only if you agree, and you can stop them at any time." },
    ],
  },
  {
    number: "6",
    heading: "LAWFUL BASIS, NOTICE AND CONSENT",
    body: [
      { t: "p", x: "We process personal data with your consent, or for a legitimate use that the law allows, such as meeting a legal duty, complying with a court order or using data that you voluntarily gave us for a specific purpose. Where consent is needed, we will give you a clear notice and ask you to take a clear action, such as tapping a button." },
      { t: "p", x: "You can withdraw consent as easily as you gave it: turn off a permission in your device settings, change your settings in the app, delete the information or your account, or write to us using the details in section 19. We will then stop that processing and ask our service providers to do the same, unless the law requires or allows it to continue. A feature that needs the data may stop working. Withdrawing consent does not affect processing that was already done lawfully." },
    ],
  },
  {
    number: "7",
    heading: "PERSONALISATION, ANALYTICS AND ADVERTISING",
    body: [
      { t: "p", x: "We use your activity and any categories you choose to decide what the Platform shows you. We use crash and performance reports to find and fix problems." },
      { t: "p", x: "The Platform does not show advertisements from third-party advertising networks and does not use advertising identifiers or tools that track you across other companies’ apps and websites. We do not sell personal data." },
    ],
  },
  {
    number: "8",
    heading: "CREATOR CONTENT AND PLATFORM RIGHTS",
    body: [
      { t: "p", x: "You keep ownership of the original content that you create. The licence you give us to host, show and promote your content, and when it ends, is explained in section 5 of our Terms of Service. This Policy does not give us any ownership of your content." },
      { t: "p", x: "We will not use your name, likeness or voice in a third party’s advertisement without your separate consent." },
    ],
  },
  {
    number: "9",
    heading: "PAYMENTS, KYC AND CREATOR PAYOUTS",
    body: [
      { t: "p", x: "Withdrawals. Before you can withdraw coins, you must complete KYC. Our authorised staff check your request and pay it to the UPI ID or bank account that you give us. Your bank and the payment system used for the transfer will receive the details needed to pay you." },
      { t: "p", x: "Buying coins. Coins cannot be bought at present. If we introduce this, the payment provider or app store will process the payment. We would receive the amount, the order and payment references and the payment status, but not your card number, UPI PIN or bank password." },
      { t: "p", x: "We use payment, payout and KYC data only to verify you, pay you, prevent fraud and meet tax, accounting and other legal duties. We never display it publicly." },
    ],
  },
  {
    number: "10",
    heading: "COMPETITIONS, REWARDS AND INTEGRITY",
    body: [
      { t: "p", x: "When you take part in a competition, we process your account, content, voting, referral and wallet data to run it, detect manipulation, check eligibility, decide and announce winners, credit prizes and handle disputes. Your entries, votes received, rank and prizes are visible to other users." },
      { t: "p", x: "We use automated checks and human review to detect bots, bought engagement, multiple accounts, false referrals and other manipulation. For example, we may check whether several accounts use the same device. A person makes the decision to reject a withdrawal or confirm a winner, and you can ask us to review a decision that affects you." },
    ],
  },
  {
    number: "11",
    heading: "AI, DEEPFAKES AND SYNTHETIC CONTENT",
    body: [
      { t: "p", x: "Automatic captions. If you use the automatic caption tool, the video you select, including its sound, is sent to OpenAI, a third-party AI provider, to turn speech into text. The app asks for your permission before it sends a video. Nothing is sent if you do not allow it or do not use the tool, and you can type captions yourself instead." },
      { t: "p", x: "Automatic content checks. The app refuses captions, comments and names that contain blocked words. We may also check a video automatically when you post it. If we do, its cover image and a few still pictures from it are sent to Amazon Rekognition, a service of Amazon Web Services, to look for nudity, sexual content, gore, self-harm and hate symbols. This check does not identify people and does not use face recognition. A video that fails is hidden, we tell you the reason, and you can appeal to our team." },
      { t: "p", x: "AI-generated content posted by users. You must label it with the “Made with AI” switch on the post screen, and everyone who watches the video sees that label. The rules are in our Terms of Service, Community Guidelines and FAQs. We may review content and technical information to identify and label, restrict or remove AI-generated or manipulated content where needed for safety or legal compliance." },
      { t: "p", x: "We remove or disable access to unlawful content within 3 hours of receiving a court order or a valid written government direction. We may preserve and share account information, logs or device information with law-enforcement agencies where the law requires it." },
    ],
  },
  {
    number: "12",
    heading: "SHARING AND DISCLOSURE",
    body: [
      { t: "p", x: "With other users. Your name, username, profile photo, posted videos with their captions and any place you add, comments, followers, votes received, points and leaderboard positions can be seen by others. If you choose “Followers only” or “Private” when you post a video, other users see it only if they follow you, or not at all. Our authorised staff can still check it for safety and legal reasons. Videos entered in a competition are always shown to everyone. Chat messages are seen by the person you send them to. A creator may be able to see who sent a tip. We do not show your mobile number, email address, date of birth, location coordinates, KYC data or payout details to other users." },
      { t: "p", x: "With service providers that work for us, only as needed for their service:" },
      { t: "b", x: "Amazon Web Services: storage of videos, profile photos and KYC images, and the automatic video checks described in section 11;" },
      { t: "b", x: "Google: push notifications (Firebase Cloud Messaging), sending emails, and sign-in with Google if you use it;" },
      { t: "b", x: "Twilio: sending one-time passwords (OTPs) by SMS;" },
      { t: "b", x: "Sentry: crash and error reports;" },
      { t: "b", x: "OpenAI: automatic captions, only when you use that tool; and" },
      { t: "b", x: "Razorpay: payment processing, only if buying coins is introduced." },
      { t: "p", x: "With others where needed: banks and payment systems that pay your withdrawal; tax authorities; courts, regulators, law-enforcement and other government authorities where the law requires or permits it; our professional advisers; and a buyer or successor if our business is reorganised or sold, who must follow this Policy." },
      { t: "p", x: "We require any third party with whom we share your data to give it the same or equal protection as this Policy and to use it only for the purpose for which we shared it. We do not sell personal data or share it with advertisers." },
    ],
  },
  {
    number: "13",
    heading: "DATA RETENTION",
    body: [
      { t: "p", x: "We keep personal data only for as long as it is needed for the purposes in this Policy or as the law requires:" },
      { t: "b", x: "Account, profile, User Content and activity: while your account is open, or until you delete the item." },
      { t: "b", x: "Registration information: the IT Rules require us to keep the information you gave to register for 180 days after your account is closed. We keep your name, username, mobile number, email address, date of birth, gender, role, sign-up and closing dates and any Google or Apple sign-in ID separately from your account, use them only where the law requires, and then erase them automatically." },
      { t: "b", x: "Records of who viewed a profile: 90 days." },
      { t: "b", x: "Videos removed for breaking our rules: hidden from other users at once and kept with the related records for 180 days after the removal, as the IT Rules require, even if you delete your account. We keep them longer only while an appeal is open or if a court or lawfully authorised agency requires it. The videos are then permanently deleted." },
      { t: "b", x: "KYC, wallet, withdrawal and tax records: for the period required by tax, accounting and other laws, and as long as needed to prevent fraud or settle a dispute." },
      { t: "b", x: "Security logs and records of processing: for at least one year where the law requires it." },
      { t: "b", x: "Support, complaint and dispute records: as long as needed to resolve the matter and show how it was handled." },
      { t: "p", x: "When data is no longer needed and no law requires us to keep it, we delete it or make it anonymous." },
    ],
  },
  {
    number: "14",
    heading: "DATA DELETION AND ACCOUNT CLOSURE",
    body: [
      { t: "p", x: "You can delete your account in the app from Settings & Help > Delete Account. If you cannot use the app, you can ask us to delete it as described on our Delete Account page. When your account is deleted:" },
      { t: "b", x: "you are signed out on every device, and your profile and videos are no longer shown;" },
      { t: "b", x: "your name, username, mobile number, email address, password, date of birth, gender, profile photo, location and push-notification token are removed from your account (section 13 explains which registration details are kept separately for 180 days);" },
      { t: "b", x: "your videos and their files, comments, likes, votes, saves, follows, blocks and notifications are deleted or removed from view;" },
      { t: "b", x: "photos of your identity document and your verification selfie are deleted from storage; and" },
      { t: "b", x: "chat messages that you sent stay visible to the people who received them, shown as coming from a deleted account." },
      { t: "p", x: "What we may keep. We may keep your wallet, tip, referral and competition records, your withdrawal records (including the payout name and the UPI ID or bank details used), your KYC result, reports and complaints, and any information the law requires us to keep, for the periods in section 13. We use them only for legal, tax, accounting, security and fraud-prevention purposes. You may ask us to delete anything that we no longer need to keep." },
      { t: "p", x: "You can also deactivate your account for a while. This hides your profile, videos and comments, but it does not delete your data. Signing in again reactivates the account." },
    ],
  },
  {
    number: "15",
    heading: "USER RIGHTS",
    body: [
      { t: "p", x: "Subject to applicable law, you have the right to:" },
      { t: "b", x: "get a summary of the personal data we process, how we process it and who we have shared it with;" },
      { t: "b", x: "correct, complete or update your personal data;" },
      { t: "b", x: "have your personal data erased;" },
      { t: "b", x: "withdraw your consent;" },
      { t: "b", x: "nominate another person to use your rights if you die or become unable to use them; and" },
      { t: "b", x: "complain to us, and then to the Data Protection Board of India." },
      { t: "p", x: "You can correct most profile details in the app. For any other request, write to us using the details in section 19 from your registered email address, or tell us your username and registered mobile number. We may need to check your identity first. We do not charge for these requests. We will respond as soon as we can, and in any case within 90 days." },
    ],
  },
  {
    number: "16",
    heading: "DATA SECURITY",
    body: [
      { t: "p", x: "We use reasonable technical and organisational safeguards to protect personal data against unauthorised access, alteration, disclosure, loss and misuse. These include encryption while data is sent between the app and our servers (HTTPS), hashed passwords, sign-in tokens that expire, private storage for KYC images that can be opened only through short-lived links, limited staff access, logging and monitoring." },
      { t: "p", x: "No electronic system is completely secure. Please protect your password and device, never share an OTP, and tell us promptly if you suspect unauthorised access." },
    ],
  },
  {
    number: "17",
    heading: "DATA BREACHES AND INCIDENT RESPONSE",
    body: [
      { t: "p", x: "If a personal data breach occurs, we will act to contain it and will notify affected users, the Data Protection Board of India, the Indian Computer Emergency Response Team (CERT-In) and any other authority, as and when the law requires. Our notice to you will explain what happened, the likely consequences, what we are doing and what you can do to protect yourself." },
    ],
  },
  {
    number: "18",
    heading: "CROSS-BORDER TRANSFERS",
    body: [
      { t: "p", x: "Some service providers listed in section 12, including Google, Twilio, Sentry and OpenAI, may process personal data outside India, including in the United States. We transfer personal data outside India only as permitted by Indian law and any restriction set by the Central Government." },
    ],
  },
  {
    number: "19",
    heading: "GRIEVANCE OFFICER AND CONTACT",
    body: [
      { t: "p", x: "For privacy questions, requests or complaints, contact:" },
      { t: "p", x: "Grievance Officer / Privacy Contact\nName: Dhruv Kathuria\nEmail: admin@gullyfame.com\nPhone: +91 98212 34605\nAddress: GULLY FAME INDIA PRIVATE LIMITED, Ground Floor, 55 B, House 55B, Satguru Ram Singh Marg, Travel Masti, Najafgarh Road Industrial Area, New Delhi, West Delhi, Delhi, 110015" },
      { t: "p", x: "We acknowledge complaints within 24 hours. We aim to resolve them within 72 hours, and complaints under the IT Rules are resolved within 7 days, or sooner where section 24 of our Terms of Service says so. If you are not satisfied with our answer, you may go to the Data Protection Board of India about personal data, once it is able to receive your complaint, or to the Grievance Appellate Committee about a decision under the IT Rules." },
    ],
  },
  {
    number: "20",
    heading: "CHANGES TO THIS POLICY",
    body: [
      { t: "p", x: "We may update this Policy when the law, our technology or our services change. We will publish the new version on this page with a new date and version number. If a change is important, we will tell you in the app or by email or other notification before it takes effect, and we will ask for your consent again where the law requires it." },
    ],
  },
  {
    number: "21",
    heading: "GOVERNING LAW",
    body: [
      { t: "p", x: "This Policy is governed by the laws of India. Disputes about privacy are handled as described in our Terms of Service. This does not limit your right to approach the Data Protection Board of India or any other authority." },
    ],
  },
  {
    number: "22",
    heading: "RELATED POLICIES",
    body: [
      { t: "p", x: "Please read this Policy together with our Terms of Service, Community Guidelines, Delete Account page and FAQs." },
    ],
  },
];
