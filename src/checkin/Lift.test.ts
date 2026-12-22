import { liftOf } from './Lift';

describe('liftOf', () => {
  it('copies Daily Log Next: a picked face grows to 1.16, a picked drop rises 6 px and grows to 1.12', () => {
    expect(liftOf('face')).toEqual({ y: 0, scale: 1.16 });
    expect(liftOf('drop')).toEqual({ y: -6, scale: 1.12 });
  });
});
