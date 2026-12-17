// 규정 문서(data/regulations/*.md)를 읽어 오는 모듈
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

export type RegulationDoc = {
  /** 문서 이름(파일 이름에서 .md를 뺀 것). 예: "휴가규정" */
  name: string;
  /** 문서 본문(마크다운) */
  content: string;
};

/**
 * 프로젝트 맨 위의 data/regulations 폴더에 있는 .md 파일을 모두 읽어 이름순으로 돌려준다.
 * 파일 순서가 늘 같아야 AI 지시문이 매번 같아져 캐시가 잘 맞는다.
 * 경로는 일부러 'data/regulations'로 고정해 둔다. 경로를 바꿀 수 있게 하면
 * 배포 때 프로젝트 전체 파일이 서버 코드에 함께 실리기 때문이다.
 */
export async function loadRegulations(): Promise<RegulationDoc[]> {
  const files = (
    await readdir(path.join(process.cwd(), "data", "regulations"))
  )
    .filter((file) => file.endsWith(".md"))
    .sort();

  return Promise.all(
    files.map(async (file) => ({
      name: file.replace(/\.md$/, ""),
      content: await readFile(
        path.join(process.cwd(), "data", "regulations", file),
        "utf8",
      ),
    })),
  );
}
