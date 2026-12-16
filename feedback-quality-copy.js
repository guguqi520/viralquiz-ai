/* Private support guidance; never requests a review or promises an entitlement. */
(function(root){"use strict";
const catalog={
  "en": {
    "heading": "Make ViralQuiz better",
    "body": "Found an incorrect answer, unclear wording, translation problem or bug? Tell us which question or screen was affected, what happened, and what you expected. Suggestions for making the game more enjoyable are welcome too. Send your feedback privately; you can leave a reply email if you want us to follow up."
  },
  "zh-CN": {
    "heading": "一起改善 ViralQuiz",
    "body": "发现答案错误、题意不清、翻译问题或游戏故障？请说明涉及的题目或页面、实际发生的情况，以及你期望的结果。也欢迎提出让游戏更有趣的建议。请通过私有反馈提交；如希望我们联系你，可留下回复邮箱。"
  },
  "zh-TW": {
    "heading": "一起改善 ViralQuiz",
    "body": "發現答案錯誤、題意不清、翻譯問題或遊戲故障？請說明涉及的題目或頁面、實際發生的情況，以及你期望的結果。也歡迎提出讓遊戲更有趣的建議。請透過私密回饋提交；如希望我們聯絡你，可留下回覆電子郵件。"
  },
  "es": {
    "heading": "Ayúdanos a mejorar ViralQuiz",
    "body": "¿Detectaste una respuesta incorrecta, una pregunta ambigua, un problema de traducción o un fallo? Indica la pregunta o pantalla afectada, qué ocurrió y qué esperabas. También nos interesan tus ideas para hacer el juego más divertido. Envía tus comentarios de forma privada; puedes dejar un correo si quieres que te contactemos."
  },
  "pt-BR": {
    "heading": "Ajude a melhorar o ViralQuiz",
    "body": "Encontrou uma resposta incorreta, uma pergunta ambígua, um problema de tradução ou uma falha? Informe a pergunta ou tela afetada, o que aconteceu e o que você esperava. Também queremos suas sugestões para tornar o jogo mais divertido. Envie o feedback de forma privada; você pode deixar um e-mail se quiser receber uma resposta."
  },
  "ja": {
    "heading": "ViralQuiz を一緒に改善しよう",
    "body": "誤った答え、分かりにくい問題文、翻訳の問題、不具合を見つけましたか？該当する問題や画面、実際に起きたこと、期待した結果を教えてください。ゲームをもっと楽しくする提案も歓迎します。フィードバックは非公開で送信できます。連絡を希望する場合は返信先メールアドレスを入力してください。"
  },
  "de": {
    "heading": "Hilf uns, ViralQuiz zu verbessern",
    "body": "Eine falsche Antwort, eine unklare Frage, einen Übersetzungsfehler oder eine Störung entdeckt? Nenne die betroffene Frage oder Seite, beschreibe, was passiert ist und was du erwartet hast. Ideen für mehr Spielspaß sind ebenfalls willkommen. Sende deine Rückmeldung privat; für eine Antwort kannst du eine E-Mail-Adresse angeben."
  },
  "fr": {
    "heading": "Aidez-nous à améliorer ViralQuiz",
    "body": "Une mauvaise réponse, une question ambiguë, un problème de traduction ou un bug ? Indiquez la question ou l’écran concerné, ce qui s’est passé et le résultat attendu. Vos idées pour rendre le jeu plus amusant sont aussi les bienvenues. Envoyez vos commentaires en privé ; vous pouvez laisser un e-mail si vous souhaitez une réponse."
  },
  "id": {
    "heading": "Bantu tingkatkan ViralQuiz",
    "body": "Menemukan jawaban salah, soal yang kurang jelas, masalah terjemahan, atau gangguan? Sebutkan soal atau layar yang bermasalah, apa yang terjadi, dan hasil yang Anda harapkan. Saran untuk membuat permainan lebih menyenangkan juga kami nantikan. Kirim masukan secara pribadi; Anda dapat menyertakan email jika ingin kami menghubungi Anda."
  },
  "ko": {
    "heading": "ViralQuiz를 함께 개선해요",
    "body": "잘못된 정답, 모호한 문제, 번역 오류 또는 버그를 발견했나요? 해당 문제나 화면, 실제로 일어난 일과 기대했던 결과를 알려 주세요. 게임을 더 재미있게 만들 아이디어도 환영합니다. 의견은 비공개로 보내며, 답변을 원하시면 이메일 주소를 남길 수 있습니다."
  }
};
root.VQLocale?.register("feedbackQuality",catalog);
if(typeof module!=="undefined"&&module.exports)module.exports=catalog;
})(typeof window!=="undefined"?window:globalThis);
