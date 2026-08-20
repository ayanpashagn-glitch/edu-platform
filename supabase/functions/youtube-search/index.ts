import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: corsHeaders,
    });
  }

  try {
    // Safely parse JSON body
    let query = "";

    try {
      const body = await req.json();
      query = body?.query ?? "";
    } catch {
      return new Response(
        JSON.stringify({
          error: "Missing or invalid JSON body",
        }),
        {
          status: 400,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        }
      );
    }

    if (!query.trim()) {
      return new Response(
        JSON.stringify({
          error: "query is required",
        }),
        {
          status: 400,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        }
      );
    }

    const apiKey = Deno.env.get("YOUTUBE_API_KEY");

    if (!apiKey) {
      return new Response(
        JSON.stringify({
          error: "YOUTUBE_API_KEY not configured",
        }),
        {
          status: 500,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        }
      );
    }

    const youtubeUrl =
      `https://www.googleapis.com/youtube/v3/search` +
      `?part=snippet` +
      `&maxResults=10` +
      `&type=video` +
      `&q=${encodeURIComponent(query)}` +
      `&key=${apiKey}`;

    const youtubeResponse = await fetch(youtubeUrl);

    if (!youtubeResponse.ok) {
      const errorText = await youtubeResponse.text();

      return new Response(
        JSON.stringify({
          error: "YouTube API request failed",
          details: errorText,
        }),
        {
          status: youtubeResponse.status,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        }
      );
    }

    const youtubeData = await youtubeResponse.json();

    const videos =
      youtubeData.items?.map((item: any) => ({
        videoId: item.id?.videoId,
        title: item.snippet?.title,
        description: item.snippet?.description,
        thumbnail:
          item.snippet?.thumbnails?.high?.url ||
          item.snippet?.thumbnails?.medium?.url ||
          item.snippet?.thumbnails?.default?.url,
        channelTitle: item.snippet?.channelTitle,
        publishedAt: item.snippet?.publishedAt,
        embedUrl: `https://www.youtube.com/embed/${item.id?.videoId}`,
        watchUrl: `https://www.youtube.com/watch?v=${item.id?.videoId}`,
      })) ?? [];

    return new Response(
      JSON.stringify({
        success: true,
        query,
        count: videos.length,
        videos,
      }),
      {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      }
    );
  } catch (error) {
    console.error(error);

    return new Response(
      JSON.stringify({
        error:
          error instanceof Error
            ? error.message
            : "Unknown server error",
      }),
      {
        status: 500,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      }
    );
  }
});
