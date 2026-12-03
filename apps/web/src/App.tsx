import { APP_NAME } from '@vo/shared';

export function App() {
  return (
    <div className="flex h-full items-center justify-center">
      <h1 className="text-3xl font-bold">Hello Office</h1>
      <span className="sr-only">{APP_NAME}</span>
    </div>
  );
}
