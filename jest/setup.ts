import { configure } from '@testing-library/react-native';

// 140 suites run in parallel; the default 1s is CPU-scheduling noise, not a
// product deadline. Individual tests keep Jest's 5s test timeout.
configure({ asyncUtilTimeout: 3_000 });
