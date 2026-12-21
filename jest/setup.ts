import { configure } from '@testing-library/react-native';

// The suite can share CPU with Gradle/typecheck/lint and runs in parallel;
// tight wall-clock deadlines turn scheduling stalls into random failures.
configure({ asyncUtilTimeout: 8_000 });
jest.setTimeout(20_000);
