/* Authored iOS presentation copy. Describes the learning flow, not user progress. */
(function(root){'use strict';
 let catalog={
  en:{
   eyebrow:'Skill paths',headline:'Learn the trick.',intro:'Start with a free worked example.',tryMethod:'Try a method',browsePaths:'All skill paths',
   sequenceTitle:'How practice works',exampleTitle:'Learn a method',exampleBody:'Free worked example.',
   guidedTitle:'Practise with hints',guidedBody:'Guided member questions.',soloTitle:'Try it solo',soloBody:'Separate questions. No hints.',
   reviewTitle:'Save and revisit',reviewBody:'Saved results and due review.',languageNote:'Member unit practice is in English and Chinese.'
  },
  'zh-CN':{
   eyebrow:'专项练习',headline:'学会一招。',intro:'从免费的解题示例开始。',tryMethod:'学个方法',browsePaths:'全部方向',
   sequenceTitle:'这样一步步练',exampleTitle:'看懂方法',exampleBody:'免费示例，分步讲解。',
   guidedTitle:'跟着提示练',guidedBody:'会员专项引导题。',soloTitle:'独立试一试',soloBody:'换一组题，不提供提示。',
   reviewTitle:'保存与复习',reviewBody:'查看已存成绩，复习到期题目。',languageNote:'会员单元练习支持中文和英文。'
  },
  es:{
   eyebrow:'Rutas de aprendizaje',headline:'Aprende el método.',intro:'Empieza con un ejemplo resuelto gratis.',tryMethod:'Prueba un método',browsePaths:'Ver rutas',
   sequenceTitle:'Así se practica',exampleTitle:'Aprende un método',exampleBody:'Ejemplo resuelto gratis.',
   guidedTitle:'Practica con pistas',guidedBody:'Preguntas guiadas para miembros.',soloTitle:'Inténtalo sin ayuda',soloBody:'Otro grupo de preguntas, sin pistas.',
   reviewTitle:'Guarda y repasa',reviewBody:'Resultados guardados y repaso programado.',languageNote:'Las unidades para miembros están en inglés y chino.'
  },
  'pt-BR':{
   eyebrow:'Trilhas de aprendizagem',headline:'Descubra o método.',intro:'Comece com um exemplo resolvido gratuito.',tryMethod:'Testar um método',browsePaths:'Ver trilhas',
   sequenceTitle:'Como a prática funciona',exampleTitle:'Aprenda um método',exampleBody:'Exemplo resolvido gratuito.',
   guidedTitle:'Pratique com dicas',guidedBody:'Questões guiadas para assinantes.',soloTitle:'Tente sem ajuda',soloBody:'Outro conjunto de questões, sem dicas.',
   reviewTitle:'Salve e revise',reviewBody:'Resultados salvos e revisões programadas.',languageNote:'A prática por unidade para assinantes está em inglês e chinês.'
  },
  ja:{
   eyebrow:'スキル別練習',headline:'解き方を見つけよう。',intro:'まずは無料の解説例から。',tryMethod:'方法を試す',browsePaths:'練習分野を見る',
   sequenceTitle:'練習の進め方',exampleTitle:'方法を知る',exampleBody:'無料の解説例で確認。',
   guidedTitle:'ヒントで練習',guidedBody:'会員向けのガイドつき問題。',soloTitle:'自力で挑戦',soloBody:'別の問題をヒントなしで。',
   reviewTitle:'記録して復習',reviewBody:'結果を保存し、時期が来たら復習。',languageNote:'会員向けの単元練習は英語と中国語に対応しています。'
  },
  de:{
   eyebrow:'Lernpfade',headline:'Entdecke den Lösungsweg.',intro:'Starte mit einem kostenlosen Lösungsbeispiel.',tryMethod:'Methode testen',browsePaths:'Alle Lernpfade',
   sequenceTitle:'So funktioniert das Üben',exampleTitle:'Methode verstehen',exampleBody:'Kostenloses Lösungsbeispiel.',
   guidedTitle:'Mit Hinweisen üben',guidedBody:'Geführte Mitgliederaufgaben.',soloTitle:'Selbst lösen',soloBody:'Andere Fragen, ohne Hinweise.',
   reviewTitle:'Speichern und wiederholen',reviewBody:'Gespeicherte Ergebnisse und fällige Wiederholungen.',languageNote:'Mitgliederübungen pro Einheit gibt es auf Englisch und Chinesisch.'
  },
  fr:{
   eyebrow:'Parcours pratiques',headline:'Trouvez la méthode.',intro:'Commencez par un exemple résolu gratuit.',tryMethod:'Essayer une méthode',browsePaths:'Tous les parcours',
   sequenceTitle:'Comment pratiquer',exampleTitle:'Découvrir la méthode',exampleBody:'Un exemple résolu gratuit.',
   guidedTitle:'Pratiquer avec des indices',guidedBody:'Exercices guidés pour les membres.',soloTitle:'Essayer en autonomie',soloBody:'Une autre série, sans indices.',
   reviewTitle:'Retrouver et réviser',reviewBody:'Résultats sauvegardés et révisions prévues.',languageNote:'Les unités pour membres sont en anglais et en chinois.'
  }
 };
 const keys=Object.keys(catalog.en);
 for(const row of Object.values(catalog)){
  if(Object.keys(row).length!==keys.length||keys.some(key=>typeof row[key]!=='string'||!row[key].trim()))throw Error('ios_discovery_locale_incomplete');
  Object.freeze(row);
 }
 const localeExtras=root.VQNewLocales||(typeof module!=="undefined"&&module.exports?require("../../../i18n-new-locales.js"):null);
 catalog=localeExtras?.extend("iosDiscovery",catalog)||catalog;
 root.VQLocale?.register('iosDiscovery',catalog);
 root.VQIOSDiscoveryCopy=Object.freeze(catalog);
 if(typeof module!=='undefined'&&module.exports)module.exports=catalog;
})(typeof window!=='undefined'?window:globalThis);
