/*
  Four new daily puzzle types, added 1 Dec 2026 for the 8–31 Dec calendar:
  काडी हलवा (kaadi-halva), नदी पार (nadi-paar), घड्याळाचे कोडे (ghadyal), खोटं नाणं (khota-nana).
  Data only. Safe to run more than once: an existing row with the same web name is updated to these texts.
*/
insert into public.puzzle_types (slug, name_mr, name_en, about_mr, about_en, how_mr, how_en, tile, sort_order, is_active, is_quick) values
  ('kaadi-halva', 'काडी हलवा', 'Move the Matchstick',
   'एक-दोन काड्या हलवा आणि काड्यांनी लिहिलेले चुकीचे गणित बरोबर करा.',
   'Move one or two matchsticks to make the matchstick sum correct.',
   'काड्यांनी लिहिलेले एक चुकीचे गणित दिसेल. वर किती काड्या हलवायच्या ते लिहिलेले असते.
हलवायच्या काडीवर टॅप करा; ती उचलली जाते. मग फिकट दिसणाऱ्या रिकाम्या जागेवर टॅप करून ती ठेवा.
सांगितलेल्याच काड्या हलवून गणित बरोबर झाले की पुढचे कोडे.
अडलात तर "मदत" कोणती काडी हलवायची ते दाखवते. "पुन्हा सुरुवात" ने कोडे पहिल्यासारखे होते.',
   'You see a wrong sum made of matchsticks. The top says how many sticks to move.
Tap a stick to pick it up, then tap a faint empty place to put it down.
Make the sum correct with exactly that many moves and the next puzzle opens.
Stuck? "Help" shows which stick to move. "Start over" resets the puzzle.',
   'का', 91, true, false),
  ('nadi-paar', 'नदी पार', 'River Crossing',
   'नियम पाळत सगळ्यांना नावेतून नदीच्या पलीकडे न्या.',
   'Ferry everyone across the river without breaking the rules.',
   'सगळ्यांना नावेतून नदीच्या पलीकडच्या काठावर न्यायचे आहे. प्रत्येक कोड्याचे नियम वर दिलेले असतात.
काठावरच्या व्यक्तीवर किंवा प्राण्यावर टॅप करून नावेत बसवा; परत टॅप केले की उतरतो.
"नाव सोडा" दाबले की नाव पलीकडे जाते. नाव कधीच रिकामी जात नाही.
नियम मोडला तर ती चाल मागे घेतली जाते. अडलात तर "मदत" पुढची चाल दाखवते.',
   'Take everyone across to the far bank by boat. Each puzzle shows its rules at the top.
Tap a person or animal on the bank to put them in the boat; tap again to take them out.
Press "Cross" and the boat goes over. It never crosses empty.
A move that breaks a rule is undone. Stuck? "Help" shows the next move.',
   'न', 92, true, false),
  ('ghadyal', 'घड्याळाचे कोडे', 'Clock Puzzle',
   'गोष्ट वाचा, वेळेचा हिशोब करा आणि घड्याळात योग्य वेळ लावा.',
   'Read the little story, work out the time and set it on the clock.',
   'प्रत्येक फेरीत एक छोटी गोष्ट आहे: गाडी कधी सुटली, प्रवास किती वेळाचा, वगैरे.
मनात वेळेचा हिशोब करा.
तास आणि मिनिटांची बटणे दाबून घड्याळाचे काटे फिरवा, मग "तपासा" दाबा.
अडलात तर "मदत" हिशोबाची पहिली पायरी दाखवते.',
   'Each round is a short story: when the bus left, how long the journey took, and so on.
Work out the time in your head.
Use the hour and minute buttons to turn the clock hands, then press "Check".
Stuck? "Help" shows the first step of the working.',
   'घ', 93, true, false),
  ('khota-nana', 'खोटं नाणं', 'Find the Fake Coin',
   'तराजूत नाणी तोला आणि मोजक्या वजनांत खोटे (जड) नाणे ओळखा.',
   'Weigh coins on the balance and find the heavier fake in a few weighings.',
   'नाण्यांपैकी एक नाणे खोटे आहे: ते बाकीच्यांपेक्षा थोडे जड आहे.
नाण्यावर टॅप करून ते डाव्या किंवा उजव्या पारड्यात ठेवा, मग "तोला" दाबा.
वर दिलेल्या वजनांतच (उदा. नऊ नाणी, दोन वेळा) खोटे नाणे शोधा.
सापडले असे वाटले की "हेच खोटे" दाबून त्या नाण्यावर टॅप करा.',
   'One coin is fake: it is a little heavier than the others.
Tap a coin to put it in the left or right pan, then press "Weigh".
Find the fake within the number of weighings shown (for example nine coins, two weighings).
When you know it, press "This is the fake" and tap that coin.',
   'ना', 94, true, false)
on conflict (slug) do update set
  name_mr = excluded.name_mr, name_en = excluded.name_en,
  about_mr = excluded.about_mr, about_en = excluded.about_en,
  how_mr = excluded.how_mr, how_en = excluded.how_en,
  tile = excluded.tile, sort_order = excluded.sort_order,
  is_active = true, is_quick = false;
