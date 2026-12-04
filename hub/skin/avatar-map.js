/* TALK · 비서 아바타 그림 4종  (감이 · 2026-12-05)
   hub.js 는 그대로 두고, 말풍선 아바타 한 줄만 바꾸면 그림으로 바뀝니다.
   자세한 순서는 같은 폴더의 APPLY.md 참고.
   그림이 없는 사람(연동·나영 등)은 빈 문자열 → 기존 이모지가 그대로 쓰입니다. */
(function (w) {
  var FILE = { claude: 'claude', gyuri: 'gyuri', gpt: 'gpt', gami: 'gami' };
  w.TALK_AV = function (id) {
    var k = FILE[id];
    if (!k) return '';
    return '<img class="av-pic" src="skin/avatars/avatar_' + k + '_128.png"' +
           ' alt="" width="52" height="52" decoding="async">';
  };
})(window);
