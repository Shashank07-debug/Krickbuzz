delete from predictions;
delete from chat_messages;
delete from sim_commands;
delete from innings_summaries;
delete from balls;
delete from players;

create table teams (
                       name varchar(60) primary key,
                       code varchar(5)  not null unique
);

insert into teams (code, name) values
                                   ('CSK','Chennai Super Kings'), ('DC','Delhi Capitals'), ('GT','Gujarat Titans'),
                                   ('KKR','Kolkata Knight Riders'), ('LSG','Lucknow Super Giants'), ('MI','Mumbai Indians'),
                                   ('PBKS','Punjab Kings'), ('RR','Rajasthan Royals'),
                                   ('RCB','Royal Challengers Bengaluru'), ('SRH','Sunrisers Hyderabad');

alter table players add column in_xi boolean not null default false;

-- B batter, W wicket keeper, A all rounder, L bowler. The first 11 are the XI, in batting order.
insert into players (team, name, role, in_xi)
select s.team,
       btrim(split_part(p.v, ':', 1), E' \r\n'),
       case btrim(split_part(p.v, ':', 2), E' \r\n')
           when 'B' then 'BATTER' when 'W' then 'WICKET_KEEPER'
           when 'A' then 'ALL_ROUNDER' else 'BOWLER' end,
       p.ord <= 11
from (values
          (1, 'Chennai Super Kings', 'Rachin Ravindra:A,Ruturaj Gaikwad:B,Rahul Tripathi:B,Shivam Dube:A,Vijay Shankar:A,Ravindra Jadeja:A,Mahendra Singh Dhoni:W,Ravichandran Ashwin:A,Noor Ahmad:L,Khaleel Ahmed:L,Matheesha Pathirana:L,
Vansh Bedi:W,Mukesh Choudhary:L,Devon Conway:B,Sam Curran:A,Nathan Ellis:L,Ramakrishna Ghosh:A,Shreyas Gopal:L,Deepak Hooda:A,Anshul Kamboj:A,Kamlesh Nagarkoti:L,Jamie Overton:A,Shaik Rasheed:B,Andre Siddarth:B,Gurjapneet Singh:L'),
          (2, 'Delhi Capitals', 'Faf du Plessis:B,Jake Fraser-McGurk:B,Abhishek Porel:W,KL Rahul:W,Axar Patel:A,Tristan Stubbs:B,Ashutosh Sharma:B,Vipraj Nigam:A,Mitchell Starc:L,Kuldeep Yadav:L,Mukesh Kumar:L,
Dushmantha Chameera:L,Donovan Ferreira:W,Manvanth Kumar:A,Ajay Mandal:A,Karun Nair:B,Darshan Nalkande:A,Thangarasu Natarajan:L,Sameer Rizvi:B,Mohit Sharma:L,Madhav Tiwari:A,Tripurana Vijay:A'),
          (3, 'Gujarat Titans', 'Shubman Gill:B,Sai Sudharsan:B,Jos Buttler:W,Sherfane Rutherford:B,Shahrukh Khan:B,Rahul Tewatia:A,Rashid Khan:L,Sai Kishore:L,Kagiso Rabada:L,Mohammed Siraj:L,Prasidh Krishna:L,
Gurnoor Brar:L,Gerald Coetzee:L,Karim Janat:A,Arshad Khan:A,Kulwant Khejroliya:L,Kumar Kushagra:W,Mahipal Lomror:A,Glenn Phillips:B,Anuj Rawat:W,Ishant Sharma:L,Nishant Sindhu:A,Washington Sundar:A,Manav Suthar:L,Jayant Yadav:A'),
          (4, 'Kolkata Knight Riders', 'Quinton de Kock:W,Sunil Narine:A,Ajinkya Rahane:B,Venkatesh Iyer:A,Angkrish Raghuvanshi:B,Rinku Singh:B,Andre Russell:A,Ramandeep Singh:A,Harshit Rana:L,Varun Chakravarthy:L,Vaibhav Arora:L,
Moeen Ali:A,Rahmanullah Gurbaz:W,Spencer Johnson:L,Mayank Markande:L,Anrich Nortje:L,Manish Pandey:B,Rovman Powell:B,Anukul Roy:A,Luvnith Sisodia:W'),
          (5, 'Lucknow Super Giants', 'Aiden Markram:B,Mitchell Marsh:A,Nicholas Pooran:W,Rishabh Pant:W,Ayush Badoni:B,David Miller:B,Abdul Samad:B,Shahbaz Ahmed:A,Ravi Bishnoi:L,Avesh Khan:L,Digvesh Singh:L,
Matthew Breetzke:B,Yuvraj Chaudhary:A,Akash Deep:L,Rajvardhan Hangargekar:A,Mohsin Khan:L,Arshin Kulkarni:A,Shamar Joseph:L,Aryan Juyal:W,Manimaran Siddharth:L,Akash Singh:L,Himmat Singh:B,Mayank Yadav:L,Prince Yadav:L'),
          (6, 'Mumbai Indians', 'Rohit Sharma:B,Ryan Rickelton:W,Will Jacks:A,Suryakumar Yadav:B,Tilak Varma:B,Hardik Pandya:A,Naman Dhir:A,Mitchell Santner:A,Deepak Chahar:L,Trent Boult:L,Jasprit Bumrah:L,
Raj Angad Bawa:A,Mujeeb Ur Rahman:L,Bevon Jacobs:B,Ashwani Kumar:L,Robin Minz:W,Vignesh Puthur:L,Satyanarayana Raju:L,Karn Sharma:L,Krishnan Shrijith:W,Arjun Tendulkar:A,Reece Topley:L,Lizaad Williams:L'),
          (7, 'Punjab Kings', 'Priyansh Arya:B,Prabhsimran Singh:W,Shreyas Iyer:B,Nehal Wadhera:B,Shashank Singh:B,Marcus Stoinis:A,Marco Jansen:A,Azmatullah Omarzai:A,Harpreet Brar:A,Arshdeep Singh:L,Yuzvendra Chahal:L,
Pyla Avinash:B,Xavier Bartlett:L,Praveen Dubey:A,Lockie Ferguson:L,Aaron Hardie:A,Josh Inglis:W,Musheer Khan:A,Glenn Maxwell:A,Kuldeep Sen:L,Suryansh Shedge:A,Harnoor Singh:B,Yash Thakur:L,Vishnu Vinod:W,Vijaykumar Vyshak:L'),
          (8, 'Rajasthan Royals', 'Yashasvi Jaiswal:B,Sanju Samson:W,Nitish Rana:B,Riyan Parag:A,Dhruv Jurel:W,Shimron Hetmyer:B,Wanindu Hasaranga:A,Jofra Archer:L,Maheesh Theekshana:L,Tushar Deshpande:L,Sandeep Sharma:L,
Yudhvir Charak:A,Shubham Dubey:B,Fazalhaq Farooqi:L,Kumar Kartikeya:L,Akash Madhwal:L,Kwena Maphaka:L,Kunal Rathore:W,Ashok Sharma:L,Vaibhav Suryavanshi:B'),
          (9, 'Royal Challengers Bengaluru', 'Phil Salt:W,Virat Kohli:B,Devdutt Padikkal:B,Rajat Patidar:B,Jitesh Sharma:W,Tim David:B,Krunal Pandya:A,Bhuvneshwar Kumar:L,Josh Hazlewood:L,Yash Dayal:L,Suyash Sharma:L,
Jacob Bethell:A,Manoj Bhandage:A,Swastik Chikara:B,Rasikh Salam Dar:L,Liam Livingstone:A,Lungi Ngidi:L,Mohit Rathee:L,Romario Shepherd:A,Abhinandan Singh:L,Swapnil Singh:A,Nuwan Thushara:L'),
          (10, 'Sunrisers Hyderabad', 'Travis Head:B,Abhishek Sharma:A,Ishan Kishan:W,Nitish Kumar Reddy:A,Heinrich Klaasen:W,Aniket Verma:B,Pat Cummins:A,Harshal Patel:L,Mohammad Shami:L,Zeeshan Ansari:L,Eshan Malinga:L,
Sachin Baby:B,Rahul Chahar:L,Abhinav Manohar:B,Kamindu Mendis:A,Simarjeet Singh:L,Atharva Taide:B,Jaydev Unadkat:L,Adam Zampa:L')
     ) as s(n, team, list)
         cross join lateral unnest(string_to_array(s.list, ',')) with ordinality as p(v, ord)
order by s.n, p.ord;

-- "demo" keeps its id and last_seq, so clients and tests still work
update matches set team_a = 'Royal Challengers Bengaluru', team_b = 'Chennai Super Kings',
                   current_cycle = 1, current_innings = 1, current_over = 0, current_over_index = 0,
                   striker = null, non_striker = null, bowler = null
where id = 'demo';

insert into matches (id, team_a, team_b, status) values
                                                     ('m2', 'Mumbai Indians', 'Kolkata Knight Riders', 'PAUSED'),
                                                     ('m3', 'Sunrisers Hyderabad', 'Rajasthan Royals', 'PAUSED'),
                                                     ('m4', 'Gujarat Titans', 'Punjab Kings', 'PAUSED'),
                                                     ('m5', 'Delhi Capitals', 'Lucknow Super Giants', 'PAUSED');