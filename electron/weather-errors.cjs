'use strict';
class WeatherError extends Error{constructor(code,message){super(message);this.name='WeatherError';this.code=code;}}
function publicWeatherError(error){return error instanceof WeatherError?error.message:'天气数据暂不可用，请稍后重试。';}
module.exports={WeatherError,publicWeatherError};
