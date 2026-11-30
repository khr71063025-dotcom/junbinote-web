# 준비노트 웹 (PC용)

태블릿 앱과 **같은 구글 계정**으로 로그인하면 메모·할 일·D-day·준비물·운세 설정이 Firebase로 실시간 동기화됩니다.
일정은 구글 캘린더를 직접 불러옵니다(여러 계정 가능).

## 설정
1. `config.js`의 `firebaseConfig`에 Firebase 웹 앱 설정값을 붙여 넣기
2. `config.js`의 `GOOGLE_CLIENT_ID`에 OAuth 웹 클라이언트 ID 붙여 넣기

## 올리기 (GitHub Pages, 무료)
1. 공개(Public) 저장소 `junbinote-web` 만들기 → 이 폴더의 파일 전부 업로드
2. 저장소 Settings › Pages › Branch: `main` / `(root)` → Save
3. 몇 분 뒤 `https://<아이디>.github.io/junbinote-web/` 로 접속

> 공개 저장소에는 설정값만 올라가고, 메모 등 데이터는 Firestore 규칙으로 본인만 읽을 수 있어요.
