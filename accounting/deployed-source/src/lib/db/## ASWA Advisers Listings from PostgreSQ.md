## ASWA Advisers Listings from PostgreSQL Database
Here's a comprehensive overview of the 29 advisers in the ASWA system:
### 📊 Summary Statistics
Total Advisers: 29
Agency Advisers (AA): 21 advisers
Financial Adviser Representatives (FAR): 8 advisers
All Active: 29/29 advisers are currently active
### 🏆 Adviser Ranks Breakdown
FAR (Financial Adviser Representative) - 8 advisers:
Ahmad Eruwan Ahmad Zaki
Aslina Mohd Amin
Mohamad Fariz Mohamad Kamis
Norehan Hashim
Nur Aiziera Sukman
Nur Liza Md. Zain
Nur Syazwanie Mustaffa
Shahizan Md Noh
AA (Agency Adviser) - 21 advisers:
Ahmad Hadi Ibrahim
ASWA Advisory Sdn Bhd - Direct Business
Azna Ventures
Ghalib Raduan
Hamizi Manap
Khairul Anuar Mat Lazim
Mohd Fadzli Md Said
Mohd Nizam Zainudin
Mohd Redzuan Shamsudin
Mohd Safwan Ab Ghani
Mohd Shamsuhardin Salleh
Muhamad Fitri Hassan
Muhammad Aizat Saad
Muhammad Faris Idrus
Muhammad Hazwan Othman
Munir Md Nor
Nur Fazliana Bohari
Nur Hafidza Asiff
Nur Shareezan Zulkipeli
Rahaimi Pin
Syazana Zawawi
### 💰 Commission Structure
AA Commission Split: 65% to adviser, 35% to ASWA
FAR Commission Split: 70% total (65% AA + 5% FAR), 30% to ASWA
Standard AA Split: 0.65 (65%)
Standard FAR Split: 0.05 (5%)
### 🔗 Hierarchy Structure
Self-Introducers: 5 advisers (ASWA Direct, Mohamad Fariz, Norehan, Nur Liza, Shahizan)
ASWA Direct Introductions: 17 advisers introduced by ASWA Direct Business
Other Introducers: 7 advisers introduced by other team members
### 📅 Appointment Timeline
Earliest AA Appointment: 2022-01-05 (ASWA Direct Business)
Latest AA Appointment: 2027-06-06 (Nur Hafidza Asiff)
FAR Appointments: Range from 2022-01-03 to 2025-10-03
### 📋 Key Observations
1. Complete Licensing: All advisers have AA licensing, with 8 also holding FAR licenses
2. Zero Sales Recorded: All advisers show totalSales: "0" - likely needs data population
3. Missing Contact Info: Most advisers lack email/phone details
4. No License Numbers: License number field is empty for all advisers
5. Active Status: 100% of advisers are marked as active
This data represents ASWA's complete adviser network as stored in the PostgreSQL database, showing a healthy mix of AA and FAR licensed professionals with standardized commission structures.
id	name	email	phone	currentRank	roles	licenseNumber	aaLicensed	farLicensed	aaCommissionSplitPct
f2cc62a1-5250-41e5-a2f9-05161fb82edd	Ahmad Eruwan Ahmad Zaki			FAR			Yes	Yes	0.65
dc0b08d4-8172-4747-94c0-40fb2d5eb4cd	Ahmad Hadi Ibrahim			AA			Yes	No	0.65
4828f1c8-9d4a-49c1-889a-9f4d0ab2331e	Aslina Mohd Amin			FAR			Yes	Yes	0.65
0b6f43b2-73e6-4b55-bcfc-aadb033cf138	ASWA Advisory Sdn Bhd - Direct Business			AA			Yes	Yes	0.65
782bf381-2868-4dff-b1e1-14fc1b5b7ee1	Azna Ventures			AA			Yes	No	0.65
1a9d54f6-c51d-4933-84b1-4b3dc08c031f	Ghalib Raduan			AA			Yes	No	0.65
8534adcc-daad-40b1-9714-cdc813581a7c	Hamizi Manap			AA			Yes	No	0.65
d609d73a-7150-4f8c-a476-9f6502a37dcd	Khairul Anuar Mat Lazim			AA			Yes	No	0.65
e805f883-6370-41f4-9cb1-5ac0f342924d	Mohamad Fariz Mohamad Kamis			FAR			Yes	Yes	0.65
07e26faa-bd21-41f2-b171-c3a85526107e	Mohd Fadzli Md Said			AA			Yes	No	0.65
039ae057-716b-497c-8ab8-6824b523be54	Mohd Nizam Zainudin			AA			Yes	No	0.65
55ae7913-d08a-4d94-aa13-70c53ee1734a	Mohd Redzuan Shamsudin			AA			Yes	No	0.65
60860579-1f8c-4b2b-b450-17735b34b919	Mohd Safwan Ab Ghani			AA			Yes	No	0.65
1f826ac4-54e2-47b2-b156-166f5a2c230f	Mohd Shamsuhardin Salleh			AA			Yes	No	0.65
7b34454a-c28c-42a0-b285-c1aa53557916	Muhamad Fitri Hassan			AA			Yes	No	0.65
dcea368c-676f-479d-b954-a1eb34c953c7	Muhammad Aizat Saad			AA			Yes	No	0.65
c7a80e61-33f7-48a9-a9f0-f4a07416051f	Muhammad Faris Idrus			AA			Yes	No	0.65
a67e0961-0854-4c5b-8d9b-751ce3538a23	Muhammad Hazwan Othman			AA			Yes	No	0.65
c7b149b0-c349-496a-9735-1f8a8ec0791a	Munir Md Nor			AA			Yes	No	0.65
03fe59c5-1dfb-4711-b96c-dd905d24a2b8	Norehan Hashim			FAR			Yes	Yes	0.65
fd3b1f61-5ac8-4246-a189-dc405b2ea78c	Nur Aiziera Sukman			FAR			Yes	Yes	0.65
b8c5944b-c6fd-4221-a0d7-1e80e51e8527	Nur Fazliana Bohari			AA			Yes	No	0.65
71b8fa14-8ec8-4239-8aac-0b982ff81d1a	Nur Hafidza Asiff			AA			Yes	No	0.65
c09d570e-ba98-4e62-bc23-65588d205baf	Nur Liza Md. Zain			FAR			Yes	Yes	0.65
07a43e63-5e16-4e11-af7f-541e02b92f2a	Nur Shareezan Zulkipeli			AA			Yes	No	0.65
923392e1-3441-4af1-add0-c032e449762b	Nur Syazwanie Mustaffa			FAR			Yes	Yes	0.65
1e92edfd-517d-402f-8bc9-46617edecde1	Rahaimi Pin			AA			Yes	No	0.65
db61797c-dd56-4b02-a104-d6dbfcfd7a41	Shahizan Md Noh			FAR			Yes	Yes	0.65
1617e086-a08d-4177-949c-b26ac141011f	Syazana Zawawi			AA			Yes