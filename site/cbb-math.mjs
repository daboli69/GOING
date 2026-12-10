// Standard normal CDF (Abramowitz-Stegun 7.1.26 on erf; error under 1.5e-7).
export function normCdf(z){
  const t=1/(1+.3275911*Math.abs(z)/Math.SQRT2),y=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-z*z/2);
  return z>=0?(1+y)/2:(1-y)/2;
}
