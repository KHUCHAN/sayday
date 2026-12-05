export interface Sound {
  id: string;
  symbol: string;
  title: string;
  contrast: string;
  instruction: string;
  cue: string;
  examples: string[];
  color: string;
}
export const sounds: Sound[] = [
  {
    id: "l",
    symbol: "/l/",
    title: "Light, little L",
    contrast: "light · right",
    instruction:
      "혀끝을 윗니 바로 뒤 잇몸에 가볍게 대세요. 한국어 ㄹ처럼 혀를 튕기지 말고, 양옆으로 공기를 흘려보내세요.",
    cue: "혀끝은 위로, 공기는 양옆으로.",
    examples: ["light", "little", "please"],
    color: "mint",
  },
  {
    id: "r",
    symbol: "/ɹ/",
    title: "Give R some room",
    contrast: "right · light",
    instruction:
      "혀를 입천장에 닿지 않게 살짝 뒤로 당기세요. 입술을 조금 둥글게 만들고 목소리를 내세요. 혀끝을 튕기지 않아요.",
    cue: "혀는 닿지 않게, 입술은 살짝 둥글게.",
    examples: ["right", "really", "around"],
    color: "peach",
  },
  {
    id: "th",
    symbol: "/θ/",
    title: "A thoughtful TH",
    contrast: "think · sink",
    instruction:
      "혀끝을 앞니 사이에 살짝 놓고 공기를 내보내세요. 목이 울리지 않는 소리예요. ㅆ이나 ㅌ으로 바뀌지 않게 천천히 연습하세요.",
    cue: "혀끝은 살짝 보이게, 바람은 계속.",
    examples: ["think", "thank", "three"],
    color: "yellow",
  },
  {
    id: "v",
    symbol: "/v/",
    title: "Feel the V",
    contrast: "very · berry",
    instruction:
      "윗니를 아랫입술에 가볍게 대고 진동을 내세요. 입술 두 개를 다물어 시작하는 /b/와 달라요. 손을 목에 대어 울림을 느껴보세요.",
    cue: "윗니 + 아랫입술 + 목의 진동.",
    examples: ["very", "available", "visit"],
    color: "mint",
  },
  {
    id: "i",
    symbol: "/ɪ/ · /i/",
    title: "Short I, long EE",
    contrast: "ship · sheep",
    instruction:
      "/ɪ/는 혀와 입술의 힘을 조금 빼고 짧게 내세요. /i/는 혀를 더 높이고 입꼬리를 살짝 벌리세요. 길이뿐 아니라 혀의 위치도 달라요.",
    cue: "ship은 편하게, sheep은 조금 더 높게.",
    examples: ["ship", "sheep", "seat"],
    color: "lavender",
  },
  {
    id: "stress",
    symbol: "DA da",
    title: "Find the rhythm",
    contrast: "REcord · reCORD",
    instruction:
      "강세가 있는 음절은 조금 길고 또렷하게 말하세요. 나머지 음절은 가볍게 이어주세요. 모든 단어를 같은 힘으로 말하지 않아도 괜찮아요.",
    cue: "중요한 단어는 또렷하게, 나머지는 가볍게.",
    examples: ["coffee", "available", "conversation"],
    color: "peach",
  },
];
export interface Lesson {
  id: string;
  title: string;
  description: string;
  category: string;
  color: string;
  icon: "coffee" | "people" | "school" | "work" | "shop" | "home";
  soundId: string;
  sentences: { text: string; korean: string; focus: string }[];
}
export const lessons: Lesson[] = [
  {
    id: "coffee",
    title: "Coffee, please",
    description: "단골 카페에서, 자연스럽게 한마디.",
    category: "Daily life",
    color: "yellow",
    icon: "coffee",
    soundId: "l",
    sentences: [
      {
        text: "Could I get a small coffee, please?",
        korean: "작은 사이즈 커피 한 잔 주실 수 있나요?",
        focus: "small과 please의 /l/ 소리를 가볍게 이어보세요.",
      },
      {
        text: "I would like it with oat milk.",
        korean: "오트밀크로 해주세요.",
        focus: "would like를 한 덩어리로 부드럽게 연결해 보세요.",
      },
      {
        text: "Thank you. Have a lovely day!",
        korean: "감사해요. 좋은 하루 보내세요!",
        focus: "Thank의 /θ/, lovely의 /l/에 집중해 보세요.",
      },
    ],
  },
  {
    id: "introductions",
    title: "A new hello",
    description: "처음 만나는 사람과, 편안한 시작.",
    category: "Connection",
    color: "mint",
    icon: "people",
    soundId: "r",
    sentences: [
      {
        text: "Hi, I recently moved to the area.",
        korean: "안녕하세요. 최근에 이 근처로 이사 왔어요.",
        focus: "recently와 area에서 혀를 입천장에 닿지 않게 해보세요.",
      },
      {
        text: "It is really nice to meet you.",
        korean: "만나서 정말 반가워요.",
        focus: "really의 /ɹ/에서 입술을 살짝 둥글게 해보세요.",
      },
      {
        text: "Would you like to grab lunch sometime?",
        korean: "언제 같이 점심 먹을래요?",
        focus: "grab과 lunch는 조금 더 또렷하게 말해보세요.",
      },
    ],
  },
  {
    id: "campus",
    title: "Speak up in class",
    description: "질문과 의견을, 자신 있게.",
    category: "Campus",
    color: "peach",
    icon: "school",
    soundId: "th",
    sentences: [
      {
        text: "I think there is another way to approach this.",
        korean: "이것에 접근하는 다른 방법이 있다고 생각해요.",
        focus: "think의 /θ/는 혀끝을 앞니 사이에 살짝 놓고 말해보세요.",
      },
      {
        text: "Could you explain the third example again?",
        korean: "세 번째 예시를 다시 설명해 주실 수 있나요?",
        focus: "third에서 바람을 먼저 내보내고 /ɹ/로 연결하세요.",
      },
      {
        text: "Thanks for sharing your thoughts.",
        korean: "생각을 나눠주셔서 감사해요.",
        focus: "Thanks와 thoughts의 /θ/를 천천히 연습해보세요.",
      },
    ],
  },
  {
    id: "interview",
    title: "Your next opportunity",
    description: "인터뷰에서, 내 이야기를 또렷하게.",
    category: "Work",
    color: "lavender",
    icon: "work",
    soundId: "v",
    sentences: [
      {
        text: "I am very excited about this opportunity.",
        korean: "이 기회가 정말 기대돼요.",
        focus: "very의 /v/에서 윗니와 아랫입술을 가볍게 대세요.",
      },
      {
        text: "I love solving problems with a team.",
        korean: "팀과 함께 문제를 해결하는 것을 좋아해요.",
        focus: "love와 solving에서 목의 진동을 느껴보세요.",
      },
      {
        text: "I am available for a conversation next week.",
        korean: "다음 주에 대화할 시간이 있어요.",
        focus: "available의 두 번째 음절에 강세를 주세요.",
      },
    ],
  },
  {
    id: "errands",
    title: "Out and about",
    description: "장보기부터 길 찾기까지.",
    category: "Daily life",
    color: "mint",
    icon: "shop",
    soundId: "i",
    sentences: [
      {
        text: "Where can I find the green tea?",
        korean: "녹차는 어디에서 찾을 수 있나요?",
        focus: "green과 tea의 /i/에서 혀를 높게 해보세요.",
      },
      {
        text: "Is this seat taken?",
        korean: "이 자리 비어 있나요?",
        focus: "this의 /ɪ/와 seat의 /i/를 구분해보세요.",
      },
      {
        text: "Could I get a receipt, please?",
        korean: "영수증을 받을 수 있나요?",
        focus: "receipt의 두 번째 음절을 길고 또렷하게 말하세요.",
      },
    ],
  },
  {
    id: "neighbors",
    title: "Around the neighborhood",
    description: "일상의 작은 대화를 즐겨보세요.",
    category: "Connection",
    color: "peach",
    icon: "home",
    soundId: "stress",
    sentences: [
      {
        text: "It is a beautiful morning for a walk.",
        korean: "산책하기 좋은 아침이네요.",
        focus: "beautiful, morning, walk를 조금 더 강조해보세요.",
      },
      {
        text: "Do you have a favorite place around here?",
        korean: "이 근처에 좋아하는 곳이 있나요?",
        focus: "favorite와 place는 또렷하게, 나머지는 가볍게 이어요.",
      },
      {
        text: "I will see you around. Take care!",
        korean: "또 봐요. 잘 지내세요!",
        focus: "see, around, care의 리듬을 느껴보세요.",
      },
    ],
  },
];
