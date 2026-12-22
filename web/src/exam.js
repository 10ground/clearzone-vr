// 시연용 시험: 더미 문항 6개, 답 선택·이동·표시·제출. 화면은 캔버스 한 장에 그린다.
const INK = '#f2f5f4', DIM = '#9aa6a8', BACK = '#14191c', N = '①②③④⑤';
export const font = (s, w = 500) => `${w} ${s}px Pretendard,"Malgun Gothic",sans-serif`;

// answer는 1~5
const QUESTIONS = [
  { stem: ['그림과 같은 회로에서 단자 A, B 사이의', '합성 저항은 몇 Ω인가?'], choices: ['4', '6', '9', '11', '13'], answer: 2, draw(d) {
    const y = 500; d.text('A', 190, y + 18); d.line([250, y], [400, y]); d.res(400, y, '4 Ω'); d.line([590, y], [730, y]);
    d.line([730, y], [730, y - 110], [880, y - 110]); d.line([730, y], [730, y + 110], [880, y + 110]); d.res(880, y - 110, '6 Ω'); d.res(880, y + 110, '3 Ω');
    d.line([1070, y - 110], [1220, y - 110], [1220, y + 110], [1070, y + 110]); d.line([1220, y], [1380, y]); d.text('B', 1405, y + 18);
  } },
  { stem: ['220 V 전원에 연결한 전열기에 5 A의 전류가', '흐른다. 소비 전력은 몇 W인가?'], choices: ['44', '215', '225', '1,100', '2,200'], answer: 4, draw(d) {
    d.line([400, 420], [400, 340], [1150, 340], [1150, 430]); d.line([400, 580], [400, 660], [1150, 660], [1150, 570]);
    d.circle(400, 500, 80); d.text('220 V', 400, 518, 50, 'center'); d.x.strokeRect(1040, 430, 220, 140); d.text('전열기', 1150, 518, 50, 'center');
    d.text('5 A →', 775, 315, 50, 'center');
  } },
  { stem: ['그래프는 어느 공장의 월별 생산량이다. 생산량이', '전월보다 가장 많이 늘어난 달은?'], choices: ['2월', '3월', '4월', '5월', '6월'], answer: 3, draw(d) {
    [30, 42, 38, 60, 66, 58].forEach((v, i) => { const x = 330 + i * 180, h = v * 5.2; d.x.fillStyle = DIM; d.x.fillRect(x, 700 - h, 100, h); d.text(v, x + 50, 680 - h, 44, 'center'); d.text(`${i + 1}월`, x + 50, 755, 42, 'center'); });
    d.line([270, 700], [1390, 700]);
  } },
  { stem: ['그림과 같은 직각삼각형에서 x의 길이는', '몇 cm인가?'], choices: ['13', '14', '15', '16', '17'], answer: 1, draw(d) {
    d.line([420, 700], [1260, 700], [1260, 350], [420, 700]); d.line([1215, 700], [1215, 655], [1260, 655]);
    d.text('12 cm', 840, 765, 50, 'center'); d.text('5 cm', 1290, 545, 50); d.text('x', 800, 495, 58, 'center');
  } },
  { stem: ['2진수 1011을 10진수로 나타낸 것은?'], choices: ['5', '7', '9', '10', '11'], answer: 5, draw(d) {
    [1, 0, 1, 1].forEach((b, i) => { const x = 490 + i * 185; d.x.strokeRect(x, 400, 150, 170); d.text(b, x + 75, 522, 100, 'center'); });
  } },
  { stem: ['빈칸에 들어갈 말로 가장 알맞은 것은?'], choices: ['at', 'by', 'from', 'of', 'with'], answer: 3, draw(d) {
    d.text('The meeting has been moved', 850, 440, 70, 'center'); d.text('_______ Monday to Wednesday.', 850, 550, 70, 'center');
  } },
];

export function createExam(canvas, changed) {
  const x = canvas.getContext('2d'), total = QUESTIONS.length;
  let page, answers, marks, cursor; // page: 문항 번호(0~) | 'review' | 'confirm' | 'done'
  const d = {
    x,
    text(s, a, b, size = 58, align = 'left', weight = 500, color = INK) { x.font = font(size, weight); x.textAlign = align; x.fillStyle = color; x.fillText(s, a, b); },
    line(...p) { x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); },
    circle(a, b, r) { x.beginPath(); x.arc(a, b, r, 0, Math.PI * 2); x.stroke(); },
    res(a, b, label) { x.strokeRect(a, b - 32, 190, 64); d.text(label, a + 95, b - 50, 54, 'center'); },
    pill(a, b, w, h) { x.beginPath(); x.roundRect(a, b, w, h, 18); },
  };
  const left = () => QUESTIONS.map((_, i) => i).filter(i => !answers[i]);
  function draw() {
    x.clearRect(0, 0, canvas.width, canvas.height); x.strokeStyle = INK; x.lineWidth = 5; x.textBaseline = 'alphabetic';
    if (typeof page === 'number') {
      const q = QUESTIONS[page];
      d.text(page + 1, 40, 92, 74, 'left', 700); q.stem.forEach((s, i) => d.text(s, 150, 85 + i * 76));
      if (marks[page]) { x.fillStyle = INK; d.pill(1440, 176, 230, 76); x.fill(); d.text('다시 보기', 1555, 230, 44, 'center', 700, BACK); }
      q.draw(d);
      q.choices.forEach((c, i) => {
        const a = 60 + i * 325, on = answers[page] === i + 1;
        if (on) { x.fillStyle = INK; d.pill(a, 830, 290, 110); x.fill(); }
        d.text(`${N[i]} ${c}`, a + 145, 908, 64, 'center', on ? 700 : 500, on ? BACK : INK);
      });
    } else if (page === 'review') {
      d.text('답안 확인', 850, 100, 74, 'center', 700);
      QUESTIONS.forEach((_, i) => {
        const a = 130 + (i % 3) * 490, b = 180 + Math.floor(i / 3) * 235;
        x.strokeStyle = answers[i] ? INK : DIM; d.pill(a, b, 460, 200); x.stroke();
        d.text(i + 1, a + 40, b + 78, 56, 'left', 700); if (marks[i]) d.text('다시 보기', a + 425, b + 74, 42, 'right');
        d.text(answers[i] ? N[answers[i] - 1] : '안 푼 문제', a + 40, b + 162, answers[i] ? 72 : 52, 'left', 500, answers[i] ? INK : DIM);
      });
      d.text('이전  돌아가기     표시  남은 문제로     다음  제출', 850, 780, 50, 'center');
    } else if (page === 'confirm') {
      const n = left().length;
      d.text('답안을 제출할까요?', 850, 360, 84, 'center', 700);
      d.text(n ? `안 푼 문제가 ${n}개 있습니다.` : '모든 문제에 답했습니다.', 850, 470, 58, 'center');
      d.text('제출하면 고칠 수 없습니다.', 850, 550, 58, 'center'); d.text('이전  돌아가기     다음  제출', 850, 780, 50, 'center');
    } else {
      d.text('제출했습니다', 850, 330, 90, 'center', 700);
      d.text(`답한 문제 ${total - left().length} / ${total}`, 850, 460, 60, 'center');
      d.text(`시연용 채점  ${QUESTIONS.filter((q, i) => q.answer === answers[i]).length}개 정답`, 850, 550, 60, 'center');
      d.text('다음  처음부터 다시', 850, 780, 50, 'center', 500, DIM);
    }
    changed();
  }
  function reset() { page = 0; answers = Array(total).fill(0); marks = Array(total).fill(false); cursor = -1; draw(); }
  reset();
  return {
    // 돌려주는 값이 'restart'면 시험을 다시 시작했다는 뜻
    press(key) {
      let out;
      if (typeof page === 'number') {
        if (key >= 1 && key <= 5) answers[page] = answers[page] === +key ? 0 : +key;
        else if (key === 'mark') marks[page] = !marks[page];
        else if (key === 'prev') page = Math.max(0, page - 1);
        else if (key === 'next') { page = page + 1 < total ? page + 1 : 'review'; cursor = -1; }
      } else if (page === 'review') {
        if (key === 'prev') page = total - 1; else if (key === 'next') page = 'confirm';
        else if (key === 'mark') { const todo = QUESTIONS.map((_, i) => i).filter(i => !answers[i] || marks[i]); if (todo.length) page = cursor = todo.find(i => i > cursor) ?? todo[0]; }
      } else if (page === 'confirm') { if (key === 'prev') page = 'review'; else if (key === 'next') page = 'done'; }
      else if (key === 'next') { reset(); out = 'restart'; }
      draw(); return out;
    },
    timeUp() { if (page !== 'done') { page = 'done'; draw(); } },
    get state() { return { page, answers: [...answers], marks: [...marks] }; },
  };
}
